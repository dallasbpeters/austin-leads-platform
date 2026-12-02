import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { USER_AGENT } from '../lib/config.ts'
import { getSite, SITE_IDS } from '../lib/sites.ts'

const locs = (xml: string, tag: 'url' | 'sitemap') =>
  [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'gu'))].map((m) => ({
    loc: m[1].match(/<loc>\s*([^<]+?)\s*<\/loc>/u)?.[1] ?? '',
    lastmod: m[1].match(/<lastmod>\s*([^<]+?)\s*<\/lastmod>/u)?.[1] ?? null,
  }))

export default defineTool({
  description:
    "List one site's public pages from its sitemap.xml (following a sitemap index), with lastmod dates. Use it to choose which pages to audit.",
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    filter: z.string().optional().describe('Only return URLs containing this text, such as "/guides/".'),
    limit: z.number().int().min(1).max(500).default(200),
  }),
  async execute({ site: siteId, filter, limit }) {
    const site = getSite(siteId)
    const fetchXml = async (url: string) => {
      const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
      if (!response.ok) throw new Error(`${url} returned ${response.status}`)
      return response.text()
    }
    const rootUrl = new URL('/sitemap.xml', site.url).toString()
    const rootXml = await fetchXml(rootUrl)
    let pages = locs(rootXml, 'url')
    for (const child of locs(rootXml, 'sitemap')) {
      if (child.loc) pages = pages.concat(locs(await fetchXml(child.loc), 'url'))
    }
    const filtered = pages.filter((p) => p.loc && (!filter || p.loc.includes(filter)))
    return { sitemap: rootUrl, total: filtered.length, pages: filtered.slice(0, limit) }
  },
})
