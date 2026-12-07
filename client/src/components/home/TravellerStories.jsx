import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchPublicPosts } from '../../services/posts'
import { fetchFeaturedStories } from '../../services/stories'

const normalizeFallbackPost = (post) => ({
  id: post.id,
  title: `A traveller’s moment in ${post.destination.name}`,
  excerpt: post.content,
  badgeLabel: 'Traveller spotlight',
  authorName: post.author?.fullName || 'Tafera traveller',
  author: post.author || null,
  destination: post.destination,
  coverImageUrl: null,
  coverImageAlt: null,
})

function StoriesSkeleton() {
  return (
    <div
      className="grid grid-cols-1 gap-7 md:grid-cols-3"
      aria-label="Loading traveller stories"
      aria-busy="true"
    >
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
        >
          <div className="aspect-[16/10] animate-pulse bg-[#ECE7DC]" />
          <div className="space-y-3 p-6">
            <div className="h-3.5 w-24 animate-pulse rounded-full bg-[#E1EFE6]" />
            <div className="h-5 w-4/5 animate-pulse rounded bg-[#E5DFD2]" />
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-full animate-pulse rounded bg-[#F4F0E8]" />
              <div className="h-3.5 w-5/6 animate-pulse rounded bg-[#F4F0E8]" />
            </div>
            <div className="flex items-center justify-between border-t border-[#F0ECE3] pt-4">
              <div className="h-3.5 w-24 animate-pulse rounded bg-[#ECE7DC]" />
              <div className="h-3.5 w-20 animate-pulse rounded bg-[#ECE7DC]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function TravellerStories() {
  const [stories, setStories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true

    const loadStories = async () => {
      setLoading(true)
      setError(null)
      try {
        const curated = await fetchFeaturedStories(3)
        if (!active) return
        if (Array.isArray(curated) && curated.length > 0) {
          setStories(curated.slice(0, 3))
          return
        }
      } catch {
        // Fall back cleanly to destination-linked public posts if curated
        // stories are temporarily unavailable.
      }

      try {
        const posts = await fetchPublicPosts(20)
        if (!active) return
        // When no manually curated stories are featured yet, highlight
        // destination-linked community posts automatically.
        setStories(
          (posts || [])
            .filter((post) => post.destination)
            .slice(0, 3)
            .map(normalizeFallbackPost),
        )
      } catch (err) {
        if (active) setError(err.message || 'Traveller stories are unavailable right now.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadStories().finally(() => {
      if (active) setLoading(false)
    })

    return () => { active = false }
  }, [])

  return (
    <section className="border-t border-[#E8E4DA] bg-[#FAF8F3] py-16 sm:py-24 transition-colors" aria-labelledby="traveller-stories-title">
      <div className="app-container">
        <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
          <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
            Field notes
          </p>
          <h2 id="traveller-stories-title" className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
            Stories from travellers
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
            First-hand moments, connected to the places that inspired them.
          </p>
        </div>

        {loading ? (
          <StoriesSkeleton />
        ) : error || stories.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-6 py-8 text-center text-sm text-[#4A5550] shadow-sm">
            {error || 'Destination-linked traveller stories will be featured here as they are shared.'}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-7 md:grid-cols-3">
            {stories.map((story, index) => {
              const coverUrl = story.coverImageUrl || story.destination?.coverImage?.imageUrl || null
              const coverAlt =
                story.coverImageAlt ||
                story.destination?.coverImage?.altText ||
                story.destination?.name ||
                story.title
              const destinationHref = story.destination?.slug
                ? `/destinations/${story.destination.slug}`
                : '/destinations'
              const destinationLabel = story.destination?.name
                ? `Explore ${story.destination.name}`
                : 'Explore destinations'
              const locationLabel =
                story.destination?.location ||
                story.destination?.country ||
                'Tafera community'

              return (
                <li
                  key={story.id}
                  className="group flex min-w-0 flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md"
                >
                  <Link
                    to={destinationHref}
                    className="relative block aspect-[16/10] overflow-hidden bg-[#14362B]"
                    aria-label={destinationLabel}
                  >
                    {coverUrl ? (
                      <>
                        <img
                          src={coverUrl}
                          alt={coverAlt}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#14362B]/40 to-transparent"
                        />
                      </>
                    ) : (
                      <div
                        className={`flex h-full items-center justify-center bg-gradient-to-br px-4 text-center text-sm font-medium text-[#FAF8F3]/90 ${
                          index % 2 === 0
                            ? 'from-[#14362B] via-[#215241] to-[#6E9883]'
                            : 'from-[#14362B] via-[#7A4435] to-[#DF6B4B]'
                        }`}
                      >
                        {story.destination?.name || 'Tafera story'}
                      </div>
                    )}
                    <span className="absolute left-4 top-4 rounded-full bg-[#FAF8F3]/95 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#14362B] shadow-sm backdrop-blur-sm">
                      {story.badgeLabel || 'Traveller spotlight'}
                    </span>
                  </Link>
                  <div className="flex flex-1 flex-col p-6">
                    <p className="inline-flex w-fit rounded-full bg-[#E1EFE6] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#14362B]">
                      {locationLabel}
                    </p>
                    <h3 className="mt-3 font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                      {story.title}
                    </h3>
                    <blockquote className="mt-3 flex-1 border-l-2 border-[#F26744] pl-3.5 text-sm leading-relaxed text-[#4A5550] line-clamp-4">
                      “{story.excerpt}”
                    </blockquote>
                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#F0ECE3] pt-4">
                      {story.author?.id ? (
                        <Link
                          to={`/users/${story.author.id}`}
                          className="truncate text-sm font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                        >
                          {story.authorName || story.author.fullName}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-semibold text-[#14362B]">
                          {story.authorName || 'Tafera traveller'}
                        </span>
                      )}
                      <Link
                        to={destinationHref}
                        className="shrink-0 text-xs font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                      >
                        {story.destination?.slug ? 'Explore place →' : 'Explore →'}
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
