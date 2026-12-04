function PillarIcon({ type }) {
  if (type === 'places') {
    return (
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8" />
        <path d="M3.6 15h16.8" />
        <path d="M12 3a13.5 13.5 0 0 0 0 18" />
        <path d="M12 3a13.5 13.5 0 0 1 0 18" />
      </svg>
    )
  }

  if (type === 'journeys') {
    return (
      <svg
        className="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="6" cy="19" r="2.5" />
        <circle cx="18" cy="5" r="2.5" />
        <path d="M8.5 19h5a3.5 3.5 0 0 0 0-7h-3a3.5 3.5 0 0 1 0-7h5" />
      </svg>
    )
  }

  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3h11a2 2 0 0 1 2 2v16l-7-3.5L5 21V5a2 2 0 0 1 2-2Z" />
    </svg>
  )
}

const PILLARS = [
  {
    label: '01',
    icon: 'places',
    title: 'Real places, real context',
    copy: 'Every destination is shaped by people who have actually been there—no recycled brochure copy.',
  },
  {
    label: '02',
    icon: 'journeys',
    title: 'Built for shared journeys',
    copy: 'From casual weekend escapes to multi-stop adventures, planning is calmer when everyone sees the same map.',
  },
  {
    label: '03',
    icon: 'memories',
    title: 'Memories that stay with you',
    copy: 'Capture your routes, photos, and notes in scrapbooks you can revisit or share with fellow travellers.',
  },
]

export default function WhyWeExist() {
  return (
    <section
      className="bg-[#FAF8F3] py-16 sm:py-24 transition-colors"
      aria-labelledby="why-we-exist-heading"
    >
      <div className="app-container">
        <div className="rounded-[2rem] border border-[#E8E4DA] bg-white px-6 py-12 shadow-sm transition-colors sm:px-12 sm:py-16">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Why we exist
            </span>
            <h2
              id="why-we-exist-heading"
              className="mt-5 font-heading text-2xl font-semibold leading-tight tracking-tight text-[#14362B] sm:text-3xl lg:text-4xl"
            >
              Because great trips shouldn’t stay trapped in saved folders and
              unfinished group chats.
            </h2>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#4A5550] sm:text-lg">
              Tafera brings discovery, honest traveller stories, group trip
              coordination, and personal scrapbooks into one calm place—so
              exploring closer to home or farther afield actually happens.
            </p>
          </div>

          <div
            aria-hidden="true"
            className="my-10 flex items-center justify-center gap-3 sm:my-12"
          >
            <span className="h-px flex-1 bg-[#E8E4DA]" />
            <span className="h-1 w-10 rounded-full bg-[#F5C761]" />
            <span className="h-px flex-1 bg-[#E8E4DA]" />
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            {PILLARS.map((pillar) => (
              <div
                key={pillar.label}
                className="flex flex-col items-center rounded-3xl border border-[#E8E4DA] bg-[#FAF8F3] px-7 py-9 text-center transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-sm"
              >
                <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] font-heading text-base font-semibold text-[#F5C761] shadow-sm">
                  {pillar.label}
                </span>
                <span
                  aria-hidden="true"
                  className="mb-3 inline-flex text-[#F26744]"
                >
                  <PillarIcon type={pillar.icon} />
                </span>
                <h3 className="mb-2.5 text-lg font-semibold text-[#14362B]">
                  {pillar.title}
                </h3>
                <p className="mx-auto max-w-[28ch] text-sm leading-relaxed text-[#4A5550]">
                  {pillar.copy}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
