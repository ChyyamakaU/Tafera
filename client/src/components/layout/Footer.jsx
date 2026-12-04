import { useContext, useState } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import FeedbackModal from '../common/FeedbackModal'

const FOOTER_LINKS = [
  { to: '/safety', label: 'Safety' },
  { to: '/privacy', label: 'Privacy Policy' },
  { to: '/terms', label: 'Terms of Service' },
  { href: 'mailto:support@tafera.app', label: 'Contact' },
]

export default function Footer() {
  const auth = useContext(AuthContext)
  const isAuthenticated = Boolean(auth?.isAuthenticated)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  return (
    <footer className="mt-auto border-t border-[#E8E4DA] bg-[#FAF8F3] transition-colors">
      <div className="app-container">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 py-8">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-3 md:gap-4 text-[#14362B] font-medium">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F26744] p-1 shadow-soft">
                <img src="/Tafera logo.svg" alt="Tafera" width="24" height="24" className="h-full w-full object-contain brightness-0 invert" />
              </span>
              <span className="font-heading font-bold tracking-tight text-[#14362B]">Tafera</span>
            </div>
            <p className="text-xs text-tafera-text-muted">
              © {new Date().getFullYear()} Tafera. Travel-focused social platform.
            </p>
          </div>
          <nav aria-label="Footer navigation" className="w-full md:w-auto">
            <ul className="flex flex-wrap items-center gap-x-5 gap-y-2.5 md:gap-6">
              {FOOTER_LINKS.map((link) => (
                <li key={link.to || link.href}>
                  {link.to ? (
                    <Link
                      to={link.to}
                      className="text-sm text-tafera-text-muted transition-colors hover:text-tafera-primary"
                    >
                      {link.label}
                    </Link>
                  ) : (
                    <a
                      href={link.href}
                      className="text-sm text-tafera-text-muted transition-colors hover:text-tafera-primary"
                    >
                      {link.label}
                    </a>
                  )}
                </li>
              ))}
              {isAuthenticated && (
                <li>
                  <button
                    type="button"
                    onClick={() => setFeedbackOpen(true)}
                    className="text-sm font-medium text-tafera-primary transition-colors hover:underline"
                  >
                    Send feedback
                  </button>
                </li>
              )}
            </ul>
          </nav>
        </div>
      </div>

      <FeedbackModal
        isOpen={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
      />
    </footer>
  )
}
