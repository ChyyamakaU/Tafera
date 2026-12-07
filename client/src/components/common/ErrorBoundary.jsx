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
        className="flex min-h-svh items-center justify-center bg-[#FAF8F3] px-4 py-12 text-[#14362B]"
      >
        <div className="w-full max-w-md rounded-3xl border border-[#E8E4DA] bg-white p-7 text-center shadow-sm sm:p-10">
          <p className="inline-flex rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#14362B]">
            Tafera
          </p>
          <h1 className="mt-4 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
            Something unexpected happened
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
            We hit a snag displaying this page. Reload to try again, or head back to your
            Tafera feed.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center rounded-full bg-[#F26744] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F26744] focus-visible:ring-offset-2"
            >
              Reload page
            </button>
            <a
              href="/feed"
              onClick={this.handleReset}
              className="inline-flex items-center justify-center rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 focus-visible:ring-offset-2"
            >
              Back to Feed
            </a>
          </div>
        </div>
      </div>
    )
  }
}
