import { Link } from 'react-router-dom'

const SECTIONS = [
  { id: 'information-we-collect', label: '1. Information We Collect' },
  { id: 'identity-verification', label: '2. Identity & Tour Guide Verification' },
  { id: 'public-vs-private', label: '3. Public vs. Private Visibility' },
  { id: 'email-and-notifications', label: '4. Email & Notifications' },
  { id: 'your-rights', label: '5. Your Rights & Data Controls' },
]

export default function PrivacyPolicy() {
  return (
    <article className="bg-tafera-bg py-6 sm:py-10">
      <div className="app-container">
        <header className="max-w-3xl border-b border-tafera-border pb-8">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex rounded-full bg-tafera-primary/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-tafera-primary">
              Legal &amp; Privacy
            </span>
            <span className="text-xs font-medium text-tafera-text-muted">
              NDPA Aligned · Version 2026-12-04
            </span>
          </div>

          <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight text-tafera-text sm:text-4xl">
            Privacy Policy
          </h1>
          <p className="mt-2 text-sm font-medium text-tafera-text-muted">
            Last updated: December 4, 2026
          </p>
          <p className="mt-4 text-base leading-relaxed text-tafera-text-muted">
            Tafera is built for travellers exploring Nigeria and connecting with trusted local
            guides. This Privacy Policy explains what personal data we collect, how we safeguard
            sensitive verification records, and the rights you hold under the{' '}
            <strong className="font-semibold text-tafera-text">
              Nigeria Data Protection Act (NDPA)
            </strong>
            .
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4 text-sm">
            <Link
              to="/terms"
              className="font-semibold text-tafera-primary hover:underline"
            >
              Read Terms of Service →
            </Link>
            <a
              href="mailto:privacy@tafera.app"
              className="text-tafera-text-muted transition-colors hover:text-tafera-primary"
            >
              privacy@tafera.app
            </a>
          </div>
        </header>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12">
          {/* Table of contents / jump links */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <nav
              aria-label="Privacy Policy sections"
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
                <Link to="/terms" className="font-semibold text-tafera-primary hover:underline">
                  Terms of Service
                </Link>
              </div>
            </nav>
          </aside>

          {/* Main editorial body */}
          <div className="max-w-3xl space-y-10 text-sm leading-relaxed text-tafera-text-muted sm:text-base">
            <section id="information-we-collect" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                1. Information We Collect
              </h2>
              <p>
                We collect only the information needed to operate Tafera&apos;s travel community,
                keep members safe, and deliver features you choose to use:
              </p>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">Account details:</strong> Your
                  full name, username, email address, password (stored strictly as a salted
                  cryptographic hash), optional bio, city and state, social links, travel
                  preferences, and a timestamped record of the Terms &amp; Privacy version you
                  accepted at signup.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">User content:</strong> Travel
                  posts, destination tags, photos, scrapbooks, comments, likes, group trip
                  listings, City Safety Alerts, and tour guide ratings or reviews you publish.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Private messages &amp; trip inquiries:
                  </strong>{' '}
                  Direct messages, message requests, and tour guide or group trip inquiries sent
                  through Tafera&apos;s inbox.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Safety reports &amp; blocks:
                  </strong>{' '}
                  Abuse, impersonation, or scam reports you submit to our moderation team, along
                  with the list of accounts you have blocked.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Technical &amp; session data:
                  </strong>{' '}
                  Essential HTTP-only session cookies, CSRF security tokens, basic security logs,
                  and recent online activity timestamps used solely to power the optional green
                  online indicator (exact last-seen times are never shown publicly).
                </li>
              </ul>
            </section>

            <section id="identity-verification" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                2. Identity &amp; Tour Guide Verification (NIN &amp; Selfie Data)
              </h2>
              <div className="rounded-2xl border border-tafera-primary/25 bg-tafera-primary/5 p-5 text-tafera-text">
                <p className="text-sm font-semibold text-tafera-primary">
                  Strict Purpose Limitation for Sensitive Verification Data
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-tafera-text-muted">
                  Your 11-digit National Identification Number (NIN) and selfie verification photo
                  are collected <strong className="font-semibold text-tafera-text">solely</strong>{' '}
                  to verify member identity and tour guide authenticity. They are strictly
                  restricted from public profiles and search results, are never sold or shared with
                  third-party advertisers, and are protected with access controls.
                </p>
              </div>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Hashing &amp; minimal visibility:
                  </strong>{' '}
                  When you submit your NIN, it is securely hashed on our servers. Only masked last
                  4 digits and your selfie photo are accessible to authorized Tafera review
                  administrators for verification decisions.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Never public or searchable:
                  </strong>{' '}
                  Verification documents, raw NIN values, and rejection notes never appear on
                  public profiles, tour guide directory listings, link previews, or search results.
                  Only your approved verification badge is displayed.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    No advertising or commercial resale:
                  </strong>{' '}
                  We never sell, rent, or disclose your NIN or selfie data to advertisers, data
                  brokers, or unrelated third parties. Access is restricted to authorized personnel
                  under administrative audit logging.
                </li>
              </ul>
            </section>

            <section id="public-vs-private" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                3. Public vs. Private Visibility
              </h2>
              <p>
                We separate what is meant to inspire the community from what stays strictly private
                to your account:
              </p>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-tafera-border bg-tafera-surface p-5">
                  <h3 className="font-heading text-base font-bold text-tafera-text">
                    Public by Default
                  </h3>
                  <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm">
                    <li>Public traveller profile (name, username, avatar, bio, city/state)</li>
                    <li>Travel posts, destination tags, photos, and public scrapbooks</li>
                    <li>Verified Member and Verified Tour Guide badges</li>
                    <li>Tour guide directory profiles, ratings, and written reviews</li>
                    <li>Shareable link previews for public posts and profiles</li>
                  </ul>
                </div>
                <div className="rounded-2xl border border-tafera-border bg-tafera-surface p-5">
                  <h3 className="font-heading text-base font-bold text-tafera-text">
                    Strictly Private
                  </h3>
                  <ul className="mt-3 list-disc space-y-1.5 pl-4 text-sm">
                    <li>Your email address and password hash</li>
                    <li>NIN and selfie identity verification records</li>
                    <li>Saved posts and saved destinations</li>
                    <li>Your blocked accounts list and safety reports</li>
                    <li>Private messages and direct trip inquiry conversations</li>
                  </ul>
                </div>
              </div>
              <p className="text-sm">
                You can further restrict your profile visibility to signed-in community members
                only at any time in{' '}
                <Link to="/settings#privacy" className="font-semibold text-tafera-primary hover:underline">
                  Settings → Privacy &amp; Safety
                </Link>
                .
              </p>
            </section>

            <section id="email-and-notifications" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                4. Email &amp; Notifications
              </h2>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Transactional verification &amp; security emails:
                  </strong>{' '}
                  When you register or update sensitive account settings, we send essential emails
                  (such as email verification links) required to secure and activate your account.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Throttled offline message alerts:
                  </strong>{' '}
                  If someone sends you a direct message or message request while you are away from
                  Tafera, we may send a throttled email notification so you do not miss an
                  important trip inquiry.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">Opt-out anytime:</strong> You
                  can turn off offline message email alerts, weekly digests, and category
                  notifications at any time in{' '}
                  <Link
                    to="/settings#notifications"
                    className="font-semibold text-tafera-primary hover:underline"
                  >
                    Settings → Notifications
                  </Link>
                  .
                </li>
              </ul>
            </section>

            <section id="your-rights" className="scroll-mt-24 space-y-4">
              <h2 className="font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                5. Your Rights &amp; Data Controls (NDPA)
              </h2>
              <p>
                Under the{' '}
                <strong className="font-semibold text-tafera-text">
                  Nigeria Data Protection Act (NDPA)
                </strong>
                , you have the right to access, correct, port, restrict, object to the processing
                of, or request deletion of your personal data. Tafera puts practical self-service
                controls directly in your hands:
              </p>
              <ul className="list-disc space-y-2.5 pl-5">
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Edit or delete content:
                  </strong>{' '}
                  Update your profile details, or edit and delete your travel posts, comments,
                  scrapbooks, and guide reviews directly on the platform.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Manage privacy &amp; presence:
                  </strong>{' '}
                  Control who can view your profile, pause incoming private messages, hide your
                  online status indicator, or manage blocked accounts in Settings.
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Export or delete your account:
                  </strong>{' '}
                  Download a machine-readable JSON copy of your personal data or permanently delete
                  your account from{' '}
                  <Link
                    to="/settings#danger"
                    className="font-semibold text-tafera-primary hover:underline"
                  >
                    Settings → Data &amp; Account Deletion
                  </Link>
                  .
                </li>
                <li>
                  <strong className="font-semibold text-tafera-text">
                    Contact our Privacy Team:
                  </strong>{' '}
                  For access, correction, deletion requests, or questions about how Tafera handles
                  your data under the NDPA, email us at{' '}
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
                Looking for our community rules and platform disclaimers?{' '}
                <Link to="/terms" className="font-semibold text-tafera-primary hover:underline">
                  Read the Terms of Service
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
