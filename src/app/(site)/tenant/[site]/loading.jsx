/*
 * Shown at once when a visitor taps a link to another public page. Without it the
 * old page stays on screen until the next page's scripts load, which can take a
 * few seconds on a phone, and visitors tap the link again and again.
 */
const PublicPageLoading = () => (
  <output className="flex min-h-screen items-center justify-center">
    <span
      className="border-primary size-10 animate-spin rounded-full border-4 border-e-transparent"
      aria-hidden="true"
    />
    <span className="sr-only">Loading the page</span>
  </output>
)

export default PublicPageLoading
