import { Link } from 'react-router-dom'

const CARDS = [
  {
    title: 'Plan by Budget',
    description: 'Find destinations that suit the way you want to spend.',
    cta: 'Explore destinations',
    to: '/destinations',
    gradient: 'from-[#14362B] via-[#1F4D3D] to-[#56816D]',
  },
  {
    title: 'Plan by Season',
    description: 'Discover places worth visiting throughout the year.',
    cta: 'Explore destinations',
    to: '/destinations',
    gradient: 'from-[#14362B] via-[#5E4A36] to-[#C87A56]',
  },
  {
    title: 'Plan by Trip Type',
    description: 'Find inspiration for solo adventures, weekends and group getaways.',
    cta: 'Explore trips',
    to: '/trips',
    gradient: 'from-[#14362B] via-[#274C45] to-[#7A9C88]',
  },
]

export default function DiscoveryFilters() {
  return (
    <section className="px-0 md:px-15 py-16 bg-tafera-bg">
      <div className="px-[15px]">
        <div className="text-center mb-12">
          <h2 className="text-3xl font-heading font-bold text-tafera-text sm:text-4xl mb-4">
            Plan by What Matters
          </h2>
          <p className="text-lg text-tafera-text-muted max-w-xl mx-auto">
            Choose how you want to explore — by budget, season or the kind of
            trip you have in mind.
          </p>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-8">
          {CARDS.map((card) => (
            <li key={card.title}>
              <Link to={card.to} className="block">
                <div
                  className="aspect-square overflow-hidden rounded-2xl border border-tafera-border bg-tafera-card group relative shadow-soft"
                >
                  <div className={`absolute inset-0 bg-gradient-to-br ${card.gradient} transition-transform duration-500 group-hover:scale-105`} />
                  <div className="absolute inset-0 p-6 flex flex-col justify-between">
                    <div>
                      <h3
                        className="font-heading font-bold text-white text-lg sm:text-xl mb-1"
                      >
                        {card.title}
                      </h3>
                      <p className="text-white/90 font-body text-sm leading-relaxed">
                        {card.description}
                      </p>
                    </div>
                    <div>
                      <span
                        className="inline-flex items-center gap-1 text-sm font-nav font-medium text-white"
                      >
                        {card.cta}
                        <svg
                          className="w-4 h-4 text-white"
                          viewBox="0 0 24 24"
                          strokeWidth="1.5"
                          stroke="currentColor"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 12h14"
                          />
                        </svg>
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
