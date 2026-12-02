import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { getSite, SITE_IDS } from '../lib/sites.ts'
import { gh, repoPath } from '../lib/github.ts'

export default defineTool({
  description: "List the files and folders in one directory of a site's repository (default branch).",
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    path: z.string().default(''),
  }),
  async execute({ site: siteId, path }) {
    const site = getSite(siteId)
    const clean = path.replace(/^\.?\/+|\/+$/gu, '')
    const entries = await gh<Array<{ name: string; path: string; type: string; size: number }>>(
      site,
      repoPath(site, `/contents/${encodeURI(clean)}?ref=${site.baseBranch}`),
    )
    return { path: clean || '/', entries: entries.map((e) => ({ path: e.path, type: e.type, size: e.size })) }
  },
})
