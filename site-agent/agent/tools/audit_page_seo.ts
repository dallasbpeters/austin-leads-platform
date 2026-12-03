import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { findBrandRuleHits } from '../lib/brand-rules.ts'
import { USER_AGENT } from '../lib/config.ts'
import { getSite, SITE_IDS, sameSite, TAX_CREDIT_SITE } from '../lib/sites.ts'
import { auditHtml, visibleText } from '../lib/seo-audit.ts'

export default defineTool({
  description:
    'Fetch one live page of a site and check its on-page SEO and AEO: title, meta description, canonical, robots, H1 and heading outline, Open Graph, JSON-LD types, image alt text, internal links, and word count. Also flags brand-rule breaks in the visible copy (federal tax credit mentions on the TSRP site, hype words, and each site\'s banned text). Pass a path like "/roofing" or a full URL on that site.',
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    path: z.string().min(1).describe('Path on the site ("/", "/solar/austin") or a full URL on the same domain.'),
  }),
  label: { start: ({ site, path }) => `Audit SEO for ${site}:${path}` },
  async execute({ site: siteId, path }) {
    const site = getSite(siteId)
    const url = new URL(path, site.url)
    if (!sameSite(site, url)) throw new Error(`Only pages on ${new URL(site.url).hostname} can be audited for ${site.id}.`)
    const started = Date.now()
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, redirect: 'follow' })
    const html = await response.text()
    const report = auditHtml(response.url || url.toString(), html)
    return {
      status: response.status,
      finalUrl: response.url,
      redirected: response.redirected,
      responseMs: Date.now() - started,
      htmlKb: Math.round(html.length / 1024),
      ...report,
      brandRuleHits: (() => {
        const text = visibleText(html)
        const hits: Array<{ rule: string; match: string }> = findBrandRuleHits(text).filter(
          (h) => h.rule !== 'tax-credit' || site.id === TAX_CREDIT_SITE,
        )
        for (const { pattern, why } of site.banned) {
          const match = text.match(pattern)
          if (match) hits.push({ rule: why, match: match[0] })
        }
        return hits
      })(),
    }
  },
})
