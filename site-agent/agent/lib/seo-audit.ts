/**
 * On-page SEO and AEO checks for one rendered HTML document.
 * Pure function over HTML so it can be tested without the network.
 */
import { parse } from 'node-html-parser'

export type Severity = 'high' | 'medium' | 'low'
export type SeoIssue = { severity: Severity; check: string; detail: string }

export type SeoReport = {
  url: string
  title: string | null
  titleLength: number
  metaDescription: string | null
  metaDescriptionLength: number
  canonical: string | null
  robots: string | null
  lang: string | null
  h1: string[]
  headings: string[]
  openGraph: Record<string, string>
  jsonLdTypes: string[]
  images: { total: number; missingAlt: number }
  links: { internal: number; external: number; nofollow: number }
  wordCount: number
  issues: SeoIssue[]
}

const TITLE_MIN = 30
const TITLE_MAX = 60
const DESCRIPTION_MIN = 70
const DESCRIPTION_MAX = 160

const collectJsonLdTypes = (value: unknown, types: Set<string>): void => {
  if (Array.isArray(value)) {
    for (const item of value) collectJsonLdTypes(item, types)
    return
  }
  if (!value || typeof value !== 'object') return
  const record = value as Record<string, unknown>
  const type = record['@type']
  if (typeof type === 'string') types.add(type)
  if (Array.isArray(type)) for (const t of type) if (typeof t === 'string') types.add(t)
  if (record['@graph']) collectJsonLdTypes(record['@graph'], types)
}

export function auditHtml(url: string, html: string): SeoReport {
  const root = parse(html, { comment: false })
  const head = root.querySelector('head') ?? root
  const meta = (selector: string) => head.querySelector(selector)?.getAttribute('content')?.trim() || null

  const title = head.querySelector('title')?.text.trim() || null
  const metaDescription = meta('meta[name="description"]')
  const canonical = head.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() || null
  const robots = meta('meta[name="robots"]')
  const lang = root.querySelector('html')?.getAttribute('lang') ?? null

  const openGraph: Record<string, string> = {}
  for (const tag of head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')) {
    const key = tag.getAttribute('property') ?? tag.getAttribute('name')
    const content = tag.getAttribute('content')
    if (key && content) openGraph[key] = content
  }

  const jsonLd = new Set<string>()
  let invalidJsonLd = 0
  for (const script of root.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      collectJsonLdTypes(JSON.parse(script.text), jsonLd)
    } catch {
      invalidJsonLd += 1
    }
  }

  const body = root.querySelector('body') ?? root
  for (const node of body.querySelectorAll('script, style, noscript, svg, template')) node.remove()

  const h1 = body.querySelectorAll('h1').map((el) => el.text.replace(/\s+/gu, ' ').trim())
  const headings = body
    .querySelectorAll('h2, h3')
    .slice(0, 25)
    .map((el) => `${el.tagName.toLowerCase()}: ${el.text.replace(/\s+/gu, ' ').trim()}`)

  const images = body.querySelectorAll('img')
  const missingAlt = images.filter((img) => img.getAttribute('alt') == null).length

  const host = new URL(url).hostname.replace(/^www\./u, '')
  let internal = 0
  let external = 0
  let nofollow = 0
  for (const link of body.querySelectorAll('a[href]')) {
    const href = link.getAttribute('href') ?? ''
    if (/nofollow/iu.test(link.getAttribute('rel') ?? '')) nofollow += 1
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) continue
    try {
      const target = new URL(href, url)
      if (target.hostname.replace(/^www\./u, '') === host) internal += 1
      else external += 1
    } catch {
      // ignore malformed hrefs
    }
  }

  const text = body.text.replace(/\s+/gu, ' ').trim()
  const wordCount = text ? text.split(' ').length : 0

  const issues: SeoIssue[] = []
  const add = (severity: Severity, check: string, detail: string) => issues.push({ severity, check, detail })

  if (!title) add('high', 'title', 'No <title>.')
  else if (title.length > TITLE_MAX) add('medium', 'title', `Title is ${title.length} characters; Google cuts off around ${TITLE_MAX}.`)
  else if (title.length < TITLE_MIN) add('low', 'title', `Title is only ${title.length} characters; there is room to name the service and city.`)

  if (!metaDescription) add('high', 'meta-description', 'No meta description.')
  else if (metaDescription.length > DESCRIPTION_MAX)
    add('low', 'meta-description', `Meta description is ${metaDescription.length} characters; aim for ${DESCRIPTION_MIN}–${DESCRIPTION_MAX}.`)
  else if (metaDescription.length < DESCRIPTION_MIN)
    add('medium', 'meta-description', `Meta description is only ${metaDescription.length} characters; aim for ${DESCRIPTION_MIN}–${DESCRIPTION_MAX}.`)

  if (!canonical) add('medium', 'canonical', 'No canonical link.')
  if (robots && /noindex/iu.test(robots)) add('high', 'robots', `Page is set to "${robots}". Confirm that is intended.`)
  if (!lang) add('low', 'lang', '<html> has no lang attribute.')

  if (h1.length === 0) add('high', 'h1', 'No <h1>.')
  else if (h1.length > 1) add('medium', 'h1', `${h1.length} <h1> elements; use one.`)

  if (!openGraph['og:title'] || !openGraph['og:description']) add('medium', 'open-graph', 'Missing og:title or og:description.')
  if (!openGraph['og:image']) add('medium', 'open-graph', 'Missing og:image, so shared links show no picture.')

  if (invalidJsonLd > 0) add('high', 'structured-data', `${invalidJsonLd} JSON-LD block(s) do not parse.`)
  if (jsonLd.size === 0) add('medium', 'structured-data', 'No JSON-LD. A local roofing/solar business should have LocalBusiness (or RoofingContractor) markup.')
  else if (![...jsonLd].some((t) => /LocalBusiness|RoofingContractor|HomeAndConstructionBusiness|Organization/u.test(t)))
    add('low', 'structured-data', `JSON-LD has ${[...jsonLd].join(', ')} but no business entity.`)

  if (missingAlt > 0) add('medium', 'images', `${missingAlt} of ${images.length} images have no alt attribute.`)
  if (wordCount < 250) add('low', 'content', `Only about ${wordCount} words of visible text; answer engines favor pages that answer the question in plain words.`)
  if (internal < 3) add('low', 'internal-links', `Only ${internal} internal links.`)

  return {
    url,
    title,
    titleLength: title?.length ?? 0,
    metaDescription,
    metaDescriptionLength: metaDescription?.length ?? 0,
    canonical,
    robots,
    lang,
    h1,
    headings,
    openGraph,
    jsonLdTypes: [...jsonLd],
    images: { total: images.length, missingAlt },
    links: { internal, external, nofollow },
    wordCount,
    issues,
  }
}

/** Visible text only, for brand-rule checks. */
export function visibleText(html: string): string {
  const root = parse(html, { comment: false })
  const body = root.querySelector('body') ?? root
  for (const node of body.querySelectorAll('script, style, noscript, svg, template')) node.remove()
  return body.text.replace(/\s+/gu, ' ').trim()
}
