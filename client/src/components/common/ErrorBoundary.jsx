import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    if (typeof this.props.onError === 'function') {
      this.props.onError(error, errorInfo)
    } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[Tafera ErrorBoundary]', error, errorInfo)
    }
  }

  handleReload = () => {
    if (typeof this.props.onReload === 'function') {
      this.props.onReload()
      return
    }
    if (typeof window !== 'undefined' && window.location) {
      window.location.reload()
    }
  }

  handleReset = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <div
        role="alert"
        className="flex min-h-svh items-center justify-center bg-tafera-bg px-4 py-12 text-tafera-text"
      >
        <div className="w-full max-w-md rounded-2xl border border-tafera-border bg-tafera-surface p-7 text-center shadow-soft sm:p-9">
          <p className="inline-flex rounded-full bg-tafera-primary/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-tafera-primary">
            Tafera
          </p>
          <h1 className="mt-4 font-heading text-2xl font-bold text-tafera-text">
            Something unexpected happened
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-tafera-text-muted">
            We hit a snag displaying this page. Reload to try again, or head back to your
            Tafera feed.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center rounded-md bg-tafera-primary px-4 py-2 text-sm font-semibold text-tafera-on-primary transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary focus-visible:ring-offset-2"
            >
              Reload page
            </button>
            <a
              href="/feed"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center rounded-md border border-tafera-border bg-tafera-card px-4 py-2 text-sm font-medium text-tafera-text transition-colors hover:border-tafera-primary hover:text-tafera-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary focus-visible:ring-offset-2"
            >
              Back to Feed
            </a>
          </div>
        </div>
      </div>
    )
  }
}
