import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { findBrandRuleHits } from '../lib/brand-rules.ts'
import { config, USER_AGENT } from '../lib/config.ts'
import { auditHtml, visibleText } from '../lib/seo-audit.ts'

export default defineTool({
  description:
    'Fetch one live page of the site and check its on-page SEO and AEO: title, meta description, canonical, robots, H1 and heading outline, Open Graph, JSON-LD types, image alt text, internal links, and word count. Also flags brand-rule breaks in the visible copy (federal tax credit mentions, hype words). Pass a path like "/roofing" or a full URL on the site.',
  inputSchema: z.object({
    path: z.string().min(1).describe('Path on the site ("/", "/solar/austin") or a full URL on the same domain.'),
  }),
  label: { start: ({ path }) => `Audit SEO for ${path}` },
  async execute({ path }) {
    const site = new URL(config.siteUrl)
    const url = new URL(path, site)
    if (url.hostname.replace(/^www\./u, '') !== site.hostname.replace(/^www\./u, '')) {
      throw new Error(`Only pages on ${site.hostname} can be audited.`)
    }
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
      brandRuleHits: findBrandRuleHits(visibleText(html)),
    }
  },
})
