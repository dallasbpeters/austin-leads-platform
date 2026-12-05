/**
 * Permanent redirects for guide URLs that moved or merged into another guide.
 * Plain data with no imports, so `next.config.mjs` can load it at build time.
 * The sitemap skips every `from` path, so search engines only see the new URL.
 */
export const GUIDE_REDIRECTS = [
  // The guide no longer covers a tax credit, so the URL stops saying it does.
  { from: '/guides/texas-solar-incentives-and-tax-credits', to: '/guides/texas-solar-incentives' },
  // Old slug still linked from Sanity cards; it was a 404.
  { from: '/guides/solar-rebates-and-incentives-texas', to: '/guides/texas-solar-incentives' },
  // Merged into the incentives guide; its canonical already pointed there.
  { from: '/guides/a-guide-to-austin-solar-rebates', to: '/guides/texas-solar-incentives' },
]

/** Slugs (without the leading slash) that redirect away and so stay out of the sitemap. */
export const REDIRECTED_GUIDE_SLUGS = new Set(GUIDE_REDIRECTS.map(({ from }) => from.replace(/^\//, '')))
