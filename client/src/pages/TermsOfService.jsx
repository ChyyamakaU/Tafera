import { Link } from 'react-router-dom'

const SECTIONS = [
  { id: 'eligibility-and-accounts', label: '1. Eligibility & Account Responsibility' },
  { id: 'community-guidelines', label: '2. Community Guidelines & Safety' },
  { id: 'verified-guides-disclaimer', label: '3. Verified Tour Guides & Trip Inquiries' },
  { id: 'user-content-license', label: '4. User Content & License' },
  { id: 'beta-termination-law', label: '5. Beta Notice, Termination & Governing Law' },
]

export default function TermsOfService() {
  return (
    <article className="bg-tafera-bg py-6 sm:py-10">
      <div className="app-container">
        <header className="max-w-3xl border-b border-tafera-border pb-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex rounded-full bg-tafera-primary/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-tafera-primary">
              Legal &amp; Terms
            </span>
            <span className="text-xs font-medium text-tafera-text-muted">
              Version 2026-12-04
            </span>
          </div>

          <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-tafera-text sm:text-4xl">
            Terms of Service
          </h1>
          <p className="mt-2 text-sm font-medium text-tafera-text-muted">
            Last updated: December 4, 2026
          </p>
          <p className="mt-4 text-base leading-relaxed text-tafera-text-muted">
            Welcome to Tafera. By creating an account or using Tafera, you agree to these Terms of
            Service and our{' '}
            <Link to="/privacy" className="font-semibold text-tafera-primary hover:underline">
              Privacy Policy
            </Link>
            . Please read them carefully—especially Section 3 regarding tour guides and trip
            inquiries.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
            <Link
              to="/privacy"
              className="font-semibold text-tafera-primary hover:underline"
            >
              Read Privacy Policy →
            </Link>
            <a
              href="mailto:support@tafera.app"
              className="text-tafera-text-muted transition-colors hover:text-tafera-primary"
            >
              support@tafera.app
            </a>
          </div>
        </header>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12">
          {/* Table of contents / jump links */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav
              aria-label="Terms of Service sections"
              className="rounded-2xl border border-tafera-border bg-tafera-surface p-4 shadow-soft"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-tafera-text-muted">
                On this page
              </p>
              <ul className="mt-3 space-y-2 text-sm">
                {SECTIONS.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className="block rounded-lg px-2.5 py-1.5 text-tafera-text-muted transition-colors hover:bg-tafera-card hover:text-tafera-primary"
                    >
                      {section.label}
                    </a>
                  </li>
                ))}
              </ul>
              <div className="mt-4 border-t border-tafera-border pt-3 text-xs text-tafera-text-muted">
                Companion document:{' '}
                <Link to="/privacy" className="font-semibold text-tafera-primary hover:underline">
                  Privacy Policy
                </Link>
              </div>
            </nav>
          </aside>

          {/* Main editorial body */}
          <div className="max-w-3xl space-y-10 text-sm leading-relaxed text-tafera-text-muted sm:text-base">
            <section id="eligibility-and-accounts" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                1. Eligibility &amp; Account Responsibility
              </h2>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">Accurate information:</strong>{' '}
                  You must provide truthful, current information when creating your Tafera account
                  and keep your profile details accurate.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    One account per person:
                  </strong>{' '}
                  Each member may maintain only one personal Tafera account. Creating duplicate,
                  automated, or impersonation accounts is prohibited.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Account &amp; credential security:
                  </strong>{' '}
                  You are responsible for safeguarding your password and for all activity conducted
                  under your account. Notify us immediately if you suspect unauthorized access.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Honest identity &amp; guide verification:
                  </strong>{' '}
                  If you apply for NIN &amp; selfie identity verification or Verified Tour Guide
                  status, you must submit only your own genuine identity details and photo.
                  Falsified or borrowed verification submissions result in immediate rejection or
                  account suspension.
                </li>
              </ul>
            </section>

            <section id="community-guidelines" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                2. Community Guidelines &amp; Safety
              </h2>
              <p>
                Tafera is a respectful travel community. We maintain zero tolerance for:
              </p>
              <ul className="list-disc space-y-2 pl-5">
                <li>Harassment, bullying, hate speech, discrimination, or threats of violence.</li>
                <li>Impersonation of other travellers, local guides, or Tafera staff.</li>
                <li>Spam, phishing links, unsolicited commercial solicitations, or fake reviews.</li>
                <li>
                  Travel scams, advance-fee fraud, deceptive tour offers, or misleading safety
                  alerts.
                </li>
              </ul>
              <p>
                Members can protect themselves at any time using Tafera&apos;s built-in{' '}
                <strong className="font-semibold text-tafera-text">blocking</strong> and{' '}
                <strong className="font-semibold text-tafera-text">reporting</strong> tools. Tafera
                reserves the right to review reports, remove content that violates these guidelines,
                revoke verification badges, and suspend or permanently terminate accounts that
                compromise community safety.
              </p>
            </section>

            <section id="verified-guides-disclaimer" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                3. Verified Tour Guides &amp; Trip Inquiries (Platform Disclaimer)
              </h2>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 text-tafera-text">
                <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                  Important Platform Disclaimer
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-tafera-text-muted">
                  Tafera is a{' '}
                  <strong className="font-semibold text-tafera-text">
                    community discovery and connection platform only
                  </strong>
                  . Tafera does <strong className="font-semibold text-tafera-text">not</strong>{' '}
                  process, hold, or escrow trip payments, does not operate or supervise tours or
                  group trips, and is not a travel agency, tour operator, broker, or insurer.
                </p>
              </div>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Scope of verification:
                  </strong>{' '}
                  Identity and Tour Guide verification confirms only the identity and profile
                  details submitted to Tafera at the time of review. A Verified badge is not an
                  endorsement, employment relationship, or guarantee of future conduct, service
                  quality, or personal safety.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Direct arrangements between members:
                  </strong>{' '}
                  All trip itineraries, schedules, pricing, payments, cancellations, refunds, and
                  personal safety precautions are strictly between the traveller and the tour guide
                  or group trip organizer.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Exercise independent judgment:
                  </strong>{' '}
                  Always verify trip details independently, review ratings and feedback, meet in
                  public locations, share your itinerary with someone you trust, and avoid sending
                  unsafe upfront transfers to unverified parties.
                </li>
              </ul>
            </section>

            <section id="user-content-license" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                4. User Content &amp; License
              </h2>
              <p>
                You retain full ownership of the travel stories, photos, scrapbooks, destination
                notes, comments, and reviews you create and share on Tafera.
              </p>
              <p>
                By posting public content on Tafera, you grant Tafera a non-exclusive, worldwide,
                royalty-free, limited license to host, store, resize, display, and distribute your
                public content in order to operate and promote the platform—including generating
                shareable link previews for public posts and profiles. You represent that you own
                or have the necessary rights to share any photos or media you upload. This license
                ends when you delete your content or your account, subject to reasonable technical
                caching and backup cycles.
              </p>
            </section>

            <section id="beta-termination-law" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                5. Beta Service Notice, Termination &amp; Governing Law
              </h2>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">Public Beta notice:</strong>{' '}
                  Tafera is currently offered in Public Beta on an{' '}
                  <strong className="font-semibold text-tafera-text">&ldquo;as is&rdquo;</strong>{' '}
                  and{' '}
                  <strong className="font-semibold text-tafera-text">
                    &ldquo;as available&rdquo;
                  </strong>{' '}
                  basis, without warranties of uninterrupted service or error-free operation. To
                  the fullest extent permitted by law, Tafera is not liable for indirect,
                  incidental, or consequential damages arising from trips, member interactions, or
                  temporary service interruptions.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">Termination:</strong> You may
                  stop using Tafera and delete your account at any time through{' '}
                  <Link
                    to="/settings#danger"
                    className="font-semibold text-tafera-primary hover:underline"
                  >
                    Settings → Data &amp; Account Deletion
                  </Link>
                  . We may suspend or terminate accounts that breach these Terms, engage in fraud,
                  or threaten member safety.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">Governing law:</strong> These
                  Terms are governed by and construed in accordance with the laws of the{' '}
                  <strong className="font-semibold text-tafera-text">
                    Federal Republic of Nigeria
                  </strong>
                  .
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">Contact us:</strong> Questions
                  about these Terms or platform support? Reach us at{' '}
                  <a
                    href="mailto:support@tafera.app"
                    className="font-semibold text-tafera-primary hover:underline"
                  >
                    support@tafera.app
                  </a>
                  . For data privacy inquiries, contact{' '}
                  <a
                    href="mailto:privacy@tafera.app"
                    className="font-semibold text-tafera-primary hover:underline"
                  >
                    privacy@tafera.app
                  </a>
                  .
                </li>
              </ul>
            </section>

            <footer className="border-t border-tafera-border pt-6 text-sm text-tafera-text-muted">
              <p>
                Want to understand how we protect your data and NIN verification records?{' '}
                <Link to="/privacy" className="font-semibold text-tafera-primary hover:underline">
                  Read the Privacy Policy
                </Link>
                .
              </p>
            </footer>
          </div>
        </div>
      </div>
    </article>
  )
}
