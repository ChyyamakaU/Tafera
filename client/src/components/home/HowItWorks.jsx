import { Link } from 'react-router-dom'

function StepIcon({ type }) {
  if (type === 'discover') {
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
        <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
      </svg>
    )
  }

  if (type === 'connect') {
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
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="3.5" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a3.5 3.5 0 0 1 0 6.75" />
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
      <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
      <circle cx="12" cy="11" r="2.25" />
    </svg>
  )
}

const STEPS = [
  {
    number: 1,
    icon: 'discover',
    title: 'Discover',
    description: 'Explore destinations and find travel inspiration.',
  },
  {
    number: 2,
    icon: 'connect',
    title: 'Connect',
    description: 'Find fellow travellers and engage with the community.',
  },
  {
    number: 3,
    icon: 'route',
    title: 'Go Together',
    description: 'Create or join a trip and experience new places with others.',
  },
]

export default function HowItWorks() {
  return (
    <section
      className="border-t border-[#E8E4DA] bg-[#FAF8F3] py-20 sm:py-24 transition-colors"
      aria-labelledby="how-it-works-heading"
    >
      <div className="app-container">
        <div className="mx-auto mb-14 max-w-2xl text-center sm:mb-16">
          <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
            Simple from start to finish
          </p>
          <h2
            id="how-it-works-heading"
            className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl"
          >
            How it works
          </h2>
        </div>

        <div className="relative grid grid-cols-1 gap-12 pt-6 md:grid-cols-3 md:gap-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[16.67%] right-[16.67%] top-6 z-0 hidden border-t-2 border-dashed border-[#D8D2C5] md:block"
          />

          {STEPS.map((step) => (
            <div
              key={step.number}
              className="relative z-10 flex flex-col items-center rounded-3xl border border-[#E8E4DA] bg-white px-8 pb-9 pt-12 text-center shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md"
            >
              <span className="absolute -top-7 left-1/2 z-20 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full bg-[#14362B] font-heading text-xl font-semibold text-[#FAF8F3] shadow-sm ring-8 ring-[#FAF8F3]">
                {step.number}
              </span>
              <span
                aria-hidden="true"
                className="mb-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] text-[#F26744]"
              >
                <StepIcon type={step.icon} />
              </span>
              <h3 className="mb-2.5 text-xl font-semibold text-[#14362B]">
                {step.title}
              </h3>
              <p className="mx-auto max-w-[26ch] text-sm leading-relaxed text-[#4A5550]">
                {step.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 text-center">
          <p className="text-sm text-[#4A5550] sm:text-base">
            Ready to start? Create your account and begin your journey.
          </p>
          <Link
            to="/register"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#F26744] px-7 py-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#DF5633]"
          >
            Sign up →
          </Link>
        </div>
      </div>
    </section>
  )
}
