import { Routes, Route, Navigate } from 'react-router-dom'

import Layout from './components/layout/Layout'
import HomeRoute from './components/auth/HomeRoute'
import Destinations from './pages/Destinations'
import Trips from './pages/Trips'
import GroupTravel from './pages/GroupTravel'
import MyGroupTrips from './pages/MyGroupTrips'
import TourGuides from './pages/TourGuides'
import MyTourGuide from './pages/MyTourGuide'
import SafetyAlerts from './pages/SafetyAlerts'
import SocialFeed from './pages/SocialFeed'
import PostDetail from './pages/PostDetail'
import TripDetail from './pages/TripDetail'
import DestinationDetail from './pages/DestinationDetail'
import MyDestinations from './pages/MyDestinations'
import MyDestinationDetail from './pages/MyDestinationDetail'
import Scrapbooks from './pages/Scrapbooks'
import ScrapbookDetail from './pages/ScrapbookDetail'
import MyScrapbooks from './pages/MyScrapbooks'
import Login from './pages/Login'
import Registration from './pages/Registration'
import AuthCallback from './pages/AuthCallback'
import VerifyEmail from './pages/VerifyEmail'
import Onboarding from './pages/Onboarding'
import Profile from './pages/Profile'
import Settings from './pages/Settings'
import PublicProfile from './pages/PublicProfile'
import FollowList from './pages/FollowList'
import Admin from './pages/Admin'
import AdminLayout from './components/admin/AdminLayout'
import AdminOverview from './pages/admin/AdminOverview'
import AdminUsers from './pages/admin/AdminUsers'
import AdminDestinations from './pages/admin/AdminDestinations'
import AdminModeration from './pages/admin/AdminModeration'
import AdminTrips from './pages/admin/AdminTrips'
import AdminTourGuides from './pages/admin/AdminTourGuides'
import AdminIdentityVerifications from './pages/admin/AdminIdentityVerifications'
import AdminSafetyAlerts from './pages/admin/AdminSafetyAlerts'
import AdminFeedback from './pages/admin/AdminFeedback'
import Notifications from './pages/Notifications'
import Inbox from './pages/Inbox'
import Search from './pages/Search'
import PrivacyPolicy from './pages/PrivacyPolicy'
import TermsOfService from './pages/TermsOfService'
import NotFound from './pages/NotFound'
import ErrorBoundary from './components/common/ErrorBoundary'
import { RequireAdmin, RequireAuth } from './components/auth/RequireAuth'
import { RequireVerifiedEmail } from './components/auth/RequireVerifiedEmail'

function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<Layout />}>
        <Route index element={<HomeRoute />} />
        <Route path="destinations" element={<Destinations />} />
        <Route path="trips" element={<RequireVerifiedEmail><Trips /></RequireVerifiedEmail>} />
        <Route path="my-trips" element={<Navigate to="/trips" replace />} />
        <Route path="trips/:tripId" element={<RequireVerifiedEmail><TripDetail /></RequireVerifiedEmail>} />
        <Route path="destinations/:slug" element={<DestinationDetail />} />
        <Route path="my-destinations" element={<RequireVerifiedEmail><MyDestinations /></RequireVerifiedEmail>} />
        <Route path="my-destinations/:slug" element={<RequireVerifiedEmail><MyDestinationDetail /></RequireVerifiedEmail>} />
        <Route path="group-travel" element={<GroupTravel />} />
        <Route path="my-group-trips" element={<RequireVerifiedEmail><MyGroupTrips /></RequireVerifiedEmail>} />
        <Route path="tour-guides" element={<TourGuides />} />
        <Route path="my-tour-guide" element={<RequireVerifiedEmail><MyTourGuide /></RequireVerifiedEmail>} />
        <Route path="safety" element={<SafetyAlerts />} />
        <Route path="social" element={<RequireVerifiedEmail><SocialFeed /></RequireVerifiedEmail>} />
        <Route path="feed" element={<RequireVerifiedEmail><SocialFeed /></RequireVerifiedEmail>} />
        <Route path="posts/:postId" element={<PostDetail />} />
        <Route path="scrapbooks" element={<Scrapbooks />} />
        <Route path="scrapbooks/:journalId" element={<ScrapbookDetail />} />
        <Route path="my-scrapbooks" element={<RequireVerifiedEmail><MyScrapbooks /></RequireVerifiedEmail>} />
        <Route path="my-scrapbook" element={<Navigate to="/my-scrapbooks" replace />} />
        <Route path="notifications" element={<RequireVerifiedEmail><Notifications /></RequireVerifiedEmail>} />
        <Route path="inbox" element={<RequireVerifiedEmail><Inbox /></RequireVerifiedEmail>} />
        <Route path="search" element={<RequireVerifiedEmail><Search /></RequireVerifiedEmail>} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Registration />} />
        <Route path="auth/callback" element={<AuthCallback />} />
        <Route path="privacy" element={<PrivacyPolicy />} />
        <Route path="terms" element={<TermsOfService />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="onboarding" element={<RequireVerifiedEmail><Onboarding /></RequireVerifiedEmail>} />
        <Route path="profile" element={<RequireVerifiedEmail><Profile /></RequireVerifiedEmail>} />
        <Route path="settings" element={<RequireAuth><Settings /></RequireAuth>} />
        <Route path="users/:userId" element={<PublicProfile />} />
        <Route path="users/:userId/followers" element={<FollowList />} />
          <Route path="users/:userId/following" element={<FollowList />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route
          path="/admin"
          element={
            <RequireVerifiedEmail>
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            </RequireVerifiedEmail>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="destinations" element={<AdminDestinations />} />
          <Route path="moderation" element={<AdminModeration />} />
          <Route path="trips" element={<AdminTrips />} />
          <Route path="tour-guides" element={<AdminTourGuides />} />
          <Route path="identity-verifications" element={<AdminIdentityVerifications />} />
          <Route path="safety-alerts" element={<AdminSafetyAlerts />} />
          <Route path="feedback" element={<AdminFeedback />} />
          <Route path="stories" element={<Admin />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </ErrorBoundary>
  )
}

export default App
