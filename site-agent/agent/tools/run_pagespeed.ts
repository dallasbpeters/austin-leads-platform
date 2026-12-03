import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { getSite, SITE_IDS } from '../lib/sites.ts'

type Audit = {
  id: string
  title: string
  score: number | null
  displayValue?: string
  details?: { type?: string; overallSavingsMs?: number; overallSavingsBytes?: number }
}

export default defineTool({
  description:
    'Run Google PageSpeed Insights (Lighthouse) on one page of a site. Returns performance, accessibility, best-practices and SEO scores, Core Web Vitals (lab and, when Google has it, real-user field data), and the biggest opportunities. Mobile by default, because most visitors browse on phones.',
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    path: z.string().min(1).describe('Path on the site, such as "/".'),
    strategy: z.enum(['mobile', 'desktop']).default('mobile'),
  }),
  label: { start: ({ site, path, strategy }) => `PageSpeed ${strategy} for ${site}:${path}` },
  async execute({ site: siteId, path, strategy }) {
    const target = new URL(path, getSite(siteId).url).toString()
    const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed')
    api.searchParams.set('url', target)
    api.searchParams.set('strategy', strategy)
    for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) api.searchParams.append('category', category)
    if (config.pagespeedKey) api.searchParams.set('key', config.pagespeedKey)

    const response = await fetch(api, { signal: AbortSignal.timeout(110_000) })
    if (!response.ok) throw new Error(`PageSpeed returned ${response.status}: ${(await response.text()).slice(0, 300)}`)
    const data = (await response.json()) as {
      lighthouseResult: { categories: Record<string, { score: number | null }>; audits: Record<string, Audit> }
      loadingExperience?: { overall_category?: string; metrics?: Record<string, { percentile: number; category: string }> }
    }
    const { categories, audits } = data.lighthouseResult
    const pct = (n: number | null | undefined) => (typeof n === 'number' ? Math.round(n * 100) : null)
    const metric = (id: string) => audits[id]?.displayValue ?? null

    const opportunities = Object.values(audits)
      .filter((a) => a.details?.type === 'opportunity' && (a.score ?? 1) < 0.9)
      .sort((a, b) => (b.details?.overallSavingsMs ?? 0) - (a.details?.overallSavingsMs ?? 0))
      .slice(0, 8)
      .map((a) => ({ id: a.id, title: a.title, savingsMs: a.details?.overallSavingsMs ?? null, savingsKb: a.details?.overallSavingsBytes ? Math.round(a.details.overallSavingsBytes / 1024) : null }))

    const failingA11y = Object.values(audits)
      .filter((a) => a.score === 0 && /color-contrast|label|alt|aria|button-name|link-name|tap-targets|heading-order/u.test(a.id))
      .map((a) => ({ id: a.id, title: a.title }))

    return {
      url: target,
      strategy,
      scores: Object.fromEntries(Object.entries(categories).map(([k, v]) => [k, pct(v.score)])),
      lab: { lcp: metric('largest-contentful-paint'), cls: metric('cumulative-layout-shift'), tbt: metric('total-blocking-time'), fcp: metric('first-contentful-paint'), speedIndex: metric('speed-index') },
      field: data.loadingExperience?.metrics
        ? { overall: data.loadingExperience.overall_category, ...Object.fromEntries(Object.entries(data.loadingExperience.metrics).map(([k, v]) => [k, `${v.percentile} (${v.category})`])) }
        : 'No real-user data from Google for this URL yet.',
      opportunities,
      failingAccessibilityAudits: failingA11y,
    }
  },
})
