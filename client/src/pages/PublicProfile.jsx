import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import ShareButton from '../components/common/ShareButton'
import ProfileActivitySections from '../components/profile/ProfileActivitySections'
import FollowConnectionsModal from '../components/profile/FollowConnectionsModal'
import ReportModal from '../components/safety/ReportModal'
import BlockConfirmModal from '../components/safety/BlockConfirmModal'
import TripInquiryModal from '../components/guides/TripInquiryModal'
import GuideReviewsSection from '../components/guides/GuideReviewsSection'
import { buildAuthLinkWithRedirect } from '../utils/safeRedirect'
import {
  getPublicProfile,
  followUser,
  unfollowUser,
  getFollowers,
  getFollowing,
} from '../services/users'
import { blockUser } from '../services/safety'
import { getErrorMessage } from '../services/errors'

const isAlreadyFollowingError = (err) =>
  err?.code === 'FOLLOW_EXISTS' ||
  err?.status === 409 ||
  /already follow/i.test(err?.message || '')

const isNotFollowingError = (err) =>
  err?.code === 'FOLLOW_NOT_FOUND' || err?.status === 404

export default function PublicProfile() {
  const { userId } = useParams()
  const { user, isAuthenticated } = useAuth()

  const [profile, setProfile] = useState(null)
  const [followers, setFollowers] = useState([])
  const [following, setFollowing] = useState([])
  const [followersTotal, setFollowersTotal] = useState(0)
  const [followingTotal, setFollowingTotal] = useState(0)
  const [isFollowing, setIsFollowing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const [followNotice, setFollowNotice] = useState(null)
  const [followLoading, setFollowLoading] = useState(false)
  const [connectionsModal, setConnectionsModal] = useState({ open: false, type: 'followers' })
  const [menuOpen, setMenuOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [blockOpen, setBlockOpen] = useState(false)
  const [blockBusy, setBlockBusy] = useState(false)
  const [blockError, setBlockError] = useState(null)
  const [blockedSuccess, setBlockedSuccess] = useState(false)
  const [inquiryOpen, setInquiryOpen] = useState(false)
  const [guideRating, setGuideRating] = useState(null)
  const menuRef = useRef(null)
  const loadVersionRef = useRef(0)

  useEffect(() => {
    if (!menuOpen) return undefined
    const handleOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const handleEsc = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [menuOpen])

  const handleConfirmBlock = async () => {
    const targetId = profile?.id || userId
    if (!targetId || blockBusy) return
    setBlockBusy(true)
    setBlockError(null)
    try {
      await blockUser(targetId)
      setBlockOpen(false)
      setBlockedSuccess(true)
    } catch (err) {
      setBlockError(getErrorMessage(err))
    } finally {
      setBlockBusy(false)
    }
  }

  const isOwner = isAuthenticated && user && user.id === userId

  const loadProfile = useCallback(async ({ showLoading = true } = {}) => {
    if (!userId) return
    loadVersionRef.current += 1
    const version = loadVersionRef.current
    if (showLoading) {
      setLoading(true)
      setLoadError(null)
    }
    try {
      const [profileData, followersData, followingData] = await Promise.all([
        getPublicProfile(userId),
        getFollowers(userId, { page: 1, limit: 10 }),
        getFollowing(userId, { page: 1, limit: 10 }),
      ])
      if (loadVersionRef.current !== version) return
      const followerRows = followersData?.followers || []
      const followingRows = followingData?.following || []
      setProfile(profileData)
      setGuideRating(profileData?.guideRating || null)
      setFollowers(followerRows)
      setFollowing(followingRows)
      setFollowersTotal(followersData?.pagination?.total ?? followerRows.length)
      setFollowingTotal(followingData?.pagination?.total ?? followingRows.length)
      if (showLoading && user?.id && followerRows.some((row) => row.user?.id === user.id)) {
        setIsFollowing(true)
      }
    } catch (err) {
      if (loadVersionRef.current !== version) return
      if (showLoading) {
        setLoadError(err.message || 'Failed to load profile.')
      }
    } finally {
      if (loadVersionRef.current === version) setLoading(false)
    }
  }, [userId, user?.id])

  // Reset per-profile follow state only when navigating to a different user profile.
  useEffect(() => {
    if (!userId) return
    setIsFollowing(false)
    setFollowNotice(null)
    setConnectionsModal({ open: false, type: 'followers' })
    loadProfile({ showLoading: true })
  }, [userId, loadProfile])

  useEffect(() => {
    if (!isAuthenticated || isOwner) {
      setIsFollowing(false)
    }
  }, [isAuthenticated, isOwner])

  const handleFollow = async () => {
    if (!isAuthenticated || isOwner || followLoading) return
    setFollowLoading(true)
    setFollowNotice(null)
    try {
      if (!isFollowing) {
        await followUser(userId)
        setIsFollowing(true)
        setFollowersTotal((count) => count + 1)
        setFollowNotice({
          type: 'success',
          message: `You're now following ${profile?.fullName || 'this traveller'}.`,
        })
      } else {
        await unfollowUser(userId)
        setIsFollowing(false)
        setFollowersTotal((count) => Math.max(0, count - 1))
        setFollowNotice({
          type: 'info',
          message: `You unfollowed ${profile?.fullName || 'this traveller'}.`,
        })
      }
      // Refresh counts silently without resetting the button state or unmounting content.
      loadProfile({ showLoading: false })
    } catch (err) {
      if (!isFollowing && isAlreadyFollowingError(err)) {
        // Keep the user on this profile, sync button state to Following, and show inline feedback.
        setIsFollowing(true)
        setFollowNotice({
          type: 'info',
          message: "You're already following this traveller.",
        })
        loadProfile({ showLoading: false })
      } else if (isFollowing && isNotFollowingError(err)) {
        setIsFollowing(false)
        setFollowNotice({
          type: 'info',
          message: "You're not following this traveller.",
        })
        loadProfile({ showLoading: false })
      } else {
        setFollowNotice({
          type: 'error',
          message: err?.message || getErrorMessage(err) || 'Failed to update follow status.',
        })
      }
    } finally {
      setFollowLoading(false)
    }
  }

  const openConnections = (type) => setConnectionsModal({ open: true, type })

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] py-20">
        <div className="app-container max-w-2xl">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-10 text-center shadow-sm">
            <div className="mx-auto h-20 w-20 animate-pulse rounded-full bg-[#ECE7DC]" />
            <div className="mx-auto mt-5 h-6 w-36 animate-pulse rounded-full bg-[#E5DFD2]" />
            <h2 className="mt-4 font-heading text-lg font-semibold text-[#14362B]">
              Loading profile...
            </h2>
            <p className="mt-2 text-sm text-[#4A5550]">
              Please wait while we load the profile.
            </p>
          </div>
        </div>
      </div>
    )
  }

  if (blockedSuccess) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] py-20">
        <div className="app-container max-w-xl text-center">
          <div
            role="status"
            className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <h1 className="font-heading text-2xl font-semibold text-[#14362B]">
              You blocked {profile?.fullName || 'this user'}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
              Their posts, profile, and messages are now hidden from you — and yours from them.
              You can manage blocked accounts anytime in Settings.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/feed">
                <Button
                  size="sm"
                  className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Back to feed
                </Button>
              </Link>
              <Link to="/settings#privacy">
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Privacy &amp; Safety
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (loadError || !profile) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] py-20">
        <div className="app-container max-w-xl text-center">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 shadow-sm">
            {loadError && (
              <p
                role="alert"
                className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
              >
                {loadError}
              </p>
            )}
            {!loadError && (
              <p className="text-sm text-[#4A5550]">This profile could not be found.</p>
            )}
            <div className="mt-6 flex justify-center">
              <Link asChild to="/">
                <Button
                  variant="outline"
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Back to home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] py-8 sm:py-12">
      <div className="app-container">
        <Link
          to="/"
          className="mb-5 inline-flex items-center text-sm font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
        >
          ← Back to home
        </Link>

        <div className="mb-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              {(profile.profileImage || profile.isOnline) && (
                <div className="relative mb-4 inline-flex shrink-0">
                  {profile.profileImage ? (
                    <span className="inline-flex h-24 w-24 overflow-hidden rounded-full bg-white shadow-sm ring-4 ring-[#FAF8F3]">
                      <img
                        src={profile.profileImage}
                        alt={`${profile.fullName}'s profile picture`}
                        className="h-full w-full object-cover"
                      />
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-[#E1EFE6] font-heading text-2xl font-semibold text-[#14362B] shadow-sm ring-4 ring-[#FAF8F3]"
                    >
                      {(profile.fullName || 'T').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <OnlineIndicator
                    isOnline={Boolean(profile.isOnline)}
                    size="lg"
                    ringClass="ring-[#FAF8F3]"
                    className="bottom-1 right-1"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                  {profile.fullName}
                </h1>
                <VerifiedBadges user={profile} />
                {profile.isVerifiedTourGuide &&
                  guideRating?.reviewCount > 0 &&
                  guideRating?.averageRating !== null && (
                    <span
                      data-testid="profile-guide-rating"
                      className="inline-flex items-center gap-1 rounded-full bg-[#FDF3DC] px-3 py-1 text-xs font-semibold text-[#8A5A00]"
                    >
                      <span aria-hidden="true">★</span>
                      <span>
                        {Number(guideRating.averageRating).toFixed(1)} (
                        {guideRating.reviewCount}{' '}
                        {guideRating.reviewCount === 1 ? 'review' : 'reviews'})
                      </span>
                    </span>
                  )}
                {profile.isOnline && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#14362B]" aria-hidden="true" />
                    Active now
                  </span>
                )}
              </div>
              {profile.username && <p className="mt-1 text-sm text-[#4A5550]">@{profile.username}</p>}
              {(profile.city || profile.state) && (
                <p className="mt-1 text-sm text-[#4A5550]">
                  {[profile.city, profile.state, 'Nigeria'].filter(Boolean).join(', ')}
                </p>
              )}
              {profile.bio && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#4A5550] sm:text-base">
                  {profile.bio}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                {[
                  ['websiteUrl', 'Website'],
                  ['instagramUrl', 'Instagram'],
                  ['tiktokUrl', 'TikTok'],
                  ['youtubeUrl', 'YouTube'],
                ]
                  .filter(([field]) => profile[field])
                  .map(([field, label]) => (
                    <a
                      key={field}
                      href={profile[field]}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      {label}
                    </a>
                  ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
              <button
                type="button"
                onClick={() => openConnections('followers')}
                className="flex min-w-[5.5rem] flex-col items-center rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2 text-center transition-colors hover:border-[#14362B]"
              >
                <span className="font-heading text-base font-semibold text-[#14362B]">
                  {followersTotal}
                </span>
                <span className="text-xs font-medium text-[#4A5550]">Followers</span>
              </button>
              <button
                type="button"
                onClick={() => openConnections('following')}
                className="flex min-w-[5.5rem] flex-col items-center rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2 text-center transition-colors hover:border-[#14362B]"
              >
                <span className="font-heading text-base font-semibold text-[#14362B]">
                  {followingTotal}
                </span>
                <span className="text-xs font-medium text-[#4A5550]">Following</span>
              </button>
              <ShareButton
                url={`/share/users/${encodeURIComponent(profile.id || userId)}`}
                title={`${profile.fullName || 'Traveller'}${profile.username ? ` (@${profile.username})` : ''} on Tafera`}
                text={profile.bio || `Check out ${profile.fullName || 'this traveller'} on Tafera.`}
                size="md"
                ariaLabel="Share profile link"
              />
              {!isOwner && isAuthenticated && (
                <>
                  <Button
                    onClick={handleFollow}
                    disabled={followLoading}
                    variant={isFollowing ? 'outline' : 'primary'}
                    aria-pressed={isFollowing}
                    className={
                      isFollowing
                        ? 'rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                        : 'rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]'
                    }
                  >
                    {followLoading
                      ? isFollowing
                        ? 'Unfollowing...'
                        : 'Following...'
                      : isFollowing
                        ? 'Following'
                        : 'Follow'}
                  </Button>
                  {profile.username !== 'tafera' && (
                    profile.allowPrivateMessages === false ? (
                      <span
                        aria-disabled="true"
                        className="inline-flex items-center justify-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2 text-xs font-medium text-[#4A5550]"
                      >
                        Private messages paused
                      </span>
                    ) : (
                      <>
                        {profile.isVerifiedTourGuide && (
                          <Button
                            type="button"
                            variant="primary"
                            onClick={() => setInquiryOpen(true)}
                            className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                          >
                            Inquire about a trip
                          </Button>
                        )}
                        <Link
                          to={`/inbox?user=${encodeURIComponent(profile.id || userId)}`}
                          className="inline-flex items-center justify-center gap-2 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]"
                        >
                          Message
                        </Link>
                      </>
                    )
                  )}
                  {profile.username !== 'tafera' && (
                    <div ref={menuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setMenuOpen((prev) => !prev)}
                        aria-label="More profile options"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E4DA] bg-white text-[#4A5550] transition-colors hover:border-[#14362B] hover:bg-[#FAF8F3] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]"
                      >
                        <span aria-hidden="true" className="text-sm font-bold leading-none tracking-widest">•••</span>
                      </button>
                      {menuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full z-30 mt-2 w-44 rounded-2xl border border-[#E8E4DA] bg-white py-1.5 shadow-lg"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false)
                              setReportOpen(true)
                            }}
                            className="block w-full px-4 py-2 text-left text-xs font-medium text-[#14362B] transition-colors hover:bg-[#FAF8F3]"
                          >
                            Report user
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuOpen(false)
                              setBlockError(null)
                              setBlockOpen(true)
                            }}
                            className="block w-full px-4 py-2 text-left text-xs font-medium text-[#B83B1D] transition-colors hover:bg-[#FDECE8]"
                          >
                            Block user
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {!isAuthenticated && (
          <section
            data-testid="profile-guest-cta"
            aria-label="Join Tafera"
            className="mb-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-5"
          >
            <div>
              <p className="font-heading text-lg font-semibold text-[#14362B]">
                Join Tafera to follow {profile.fullName || 'this traveller'} or send a message
              </p>
              <p className="mt-1 text-sm text-[#4A5550]">
                Sign in or create a free account to connect with verified travellers across Nigeria.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-0 sm:shrink-0">
              <Link
                to={buildAuthLinkWithRedirect(
                  '/register',
                  `/users/${profile.id || userId}`,
                )}
              >
                <Button
                  variant="primary"
                  className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Create account
                </Button>
              </Link>
              <Link
                to={buildAuthLinkWithRedirect(
                  '/login',
                  `/users/${profile.id || userId}`,
                )}
              >
                <Button
                  variant="outline"
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Sign in
                </Button>
              </Link>
            </div>
          </section>
        )}

        {followNotice && (
          <div
            role={followNotice.type === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`mb-6 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm ${
              followNotice.type === 'error'
                ? 'border-[#F26744]/30 bg-[#FDECE8] text-[#B83B1D]'
                : 'border-[#14362B]/15 bg-[#E1EFE6] text-[#14362B]'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {followNotice.type !== 'error' && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-[#14362B]"
                />
              )}
              <span>{followNotice.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFollowNotice(null)}
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:bg-white/70"
              aria-label="Dismiss notification"
            >
              Dismiss
            </button>
          </div>
        )}

        <ProfileActivitySections
          userId={profile.id || userId}
          isOwnProfile={Boolean(isOwner)}
          profileName={profile.fullName || 'This traveller'}
        />

        {profile.isVerifiedTourGuide && (
          <GuideReviewsSection
            guideUserId={profile.id || userId}
            guideName={profile.fullName || 'this tour guide'}
            onSummaryChange={setGuideRating}
          />
        )}

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-[#14362B]">
                Followers ({followersTotal})
              </h2>
              {followersTotal > 0 && (
                <button
                  type="button"
                  onClick={() => openConnections('followers')}
                  className="text-xs font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                >
                  View all
                </button>
              )}
            </div>
            {followers.length > 0 ? (
              <ul className="space-y-3">
                {followers.map((follow) => (
                  <li key={follow.user.id} className="flex items-center gap-3.5">
                    {follow.user.profileImage && (
                      <img
                        src={follow.user.profileImage}
                        alt={`${follow.user.fullName}'s profile picture`}
                        className="h-10 w-10 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                      />
                    )}
                    <div>
                      <Link
                        to={`/users/${follow.user.id}`}
                        className="font-medium text-[#14362B] transition-colors hover:text-[#F26744]"
                      >
                        {follow.user.fullName}
                      </Link>
                      <p className="text-xs text-[#4A5550]">
                        followed {new Date(follow.followedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#4A5550]">
                No followers yet.
              </p>
            )}
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-[#14362B]">
                Following ({followingTotal})
              </h2>
              {followingTotal > 0 && (
                <button
                  type="button"
                  onClick={() => openConnections('following')}
                  className="text-xs font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                >
                  View all
                </button>
              )}
            </div>
            {following.length > 0 ? (
              <ul className="space-y-3">
                {following.map((follow) => (
                  <li key={follow.user.id} className="flex items-center gap-3.5">
                    {follow.user.profileImage && (
                      <img
                        src={follow.user.profileImage}
                        alt={`${follow.user.fullName}'s profile picture`}
                        className="h-10 w-10 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                      />
                    )}
                    <div>
                      <Link
                        to={`/users/${follow.user.id}`}
                        className="font-medium text-[#14362B] transition-colors hover:text-[#F26744]"
                      >
                        {follow.user.fullName}
                      </Link>
                      <p className="text-xs text-[#4A5550]">
                        followed {new Date(follow.followedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#4A5550]">
                Not following anyone yet.
              </p>
            )}
          </div>
        </div>

        <FollowConnectionsModal
          isOpen={connectionsModal.open}
          type={connectionsModal.type}
          userId={profile.id || userId}
          profileName={profile.fullName || 'Traveller'}
          canUnfollow={Boolean(isOwner)}
          onClose={() => setConnectionsModal((current) => ({ ...current, open: false }))}
          onTypeChange={(nextType) => setConnectionsModal({ open: true, type: nextType })}
          onFollowingChanged={(delta) => {
            setFollowingTotal((count) => Math.max(0, count + delta))
            loadProfile({ showLoading: false })
          }}
        />

        <ReportModal
          isOpen={reportOpen}
          targetType="user"
          targetId={profile.id || userId}
          targetLabel={profile.fullName || 'user'}
          targetUserId={profile.id || userId}
          targetUserName={profile.fullName || 'this user'}
          onClose={() => setReportOpen(false)}
          onUserBlocked={() => {
            setReportOpen(false)
            setBlockedSuccess(true)
          }}
        />

        <BlockConfirmModal
          isOpen={blockOpen}
          userName={profile.fullName || 'this user'}
          busy={blockBusy}
          error={blockError}
          onConfirm={handleConfirmBlock}
          onCancel={() => {
            setBlockOpen(false)
            setBlockError(null)
          }}
        />

        <TripInquiryModal
          isOpen={inquiryOpen}
          guide={profile}
          onClose={() => setInquiryOpen(false)}
        />

        <div className="mt-10 flex justify-end">
          <Link asChild to="/">
            <Button
              variant="outline"
              className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Back to home
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
