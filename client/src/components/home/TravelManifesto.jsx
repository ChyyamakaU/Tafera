export default function TravelManifesto() {
  return (
    <section
      className="bg-tafera-bg py-8 sm:py-14 transition-colors"
      aria-labelledby="travel-manifesto-heading"
    >
      <div className="app-container">
        <div className="rounded-3xl bg-[#14362B] px-6 py-14 shadow-card sm:px-12 sm:py-20 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <span
              aria-hidden="true"
              className="mb-5 inline-block h-1 w-12 rounded-full bg-[#F5C761] sm:mb-6"
            />
            <h2
              id="travel-manifesto-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-white sm:text-4xl lg:text-5xl leading-[1.14]"
            >
              It’s not just{' '}
              <em className="font-heading italic font-semibold text-[#F5C761]">
                where you go.
              </em>{' '}
              <span className="mt-1 block">It’s who you go with.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:mt-6 sm:text-base lg:text-lg">
              Travel feels different when you can share the experience — even if
              you’ve never met before.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
