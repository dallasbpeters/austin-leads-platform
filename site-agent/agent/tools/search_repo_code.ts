import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { getSite, SITE_IDS } from '../lib/sites.ts'
import { gh } from '../lib/github.ts'

export default defineTool({
  description:
    `Search one site's repository code on the default branch (GitHub code search). Use plain terms, optionally with qualifiers like "path:src/components" or "extension:jsx". Rate limited to a few searches a minute, so search with intent.`,
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    query: z.string().min(2),
  }),
  label: { start: ({ site, query }) => `Search ${site} code for ${query}` },
  async execute({ site: siteId, query }) {
    const site = getSite(siteId)
    const result = await gh<{ total_count: number; items: Array<{ path: string; text_matches?: Array<{ fragment: string }> }> }>(
      site,
      `/search/code?per_page=30&q=${encodeURIComponent(`${query} repo:${site.repo}`)}`,
    )
    return {
      total: result.total_count,
      files: result.items.map((item) => item.path),
    }
  },
})
