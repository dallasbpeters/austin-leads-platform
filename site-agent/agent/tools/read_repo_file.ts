import { defineTool, offloadContent } from 'eve/tools'
import { z } from 'zod'

import { getSite, SITE_IDS } from '../lib/sites.ts'
import { readRepoFile } from '../lib/github.ts'

export default defineTool({
  description:
    'Read a text file from one site\'s repository (default branch). Always read a file before proposing a change to it. Paths are repo-relative, such as "src/components/hero.jsx" or "DESIGN.md".',
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    path: z.string().min(1),
    startLine: z.number().int().min(1).optional(),
    endLine: z.number().int().min(1).optional(),
  }),
  label: { start: ({ site, path }) => `Read ${site}:${path}` },
  async execute({ site: siteId, path, startLine, endLine }) {
    const site = getSite(siteId)
    const file = await readRepoFile(site, path.replace(/^\.?\/+/u, ''))
    if (!file) return { path, exists: false }
    const lines = file.content.split('\n')
    const from = (startLine ?? 1) - 1
    const to = endLine ?? lines.length
    return {
      path,
      exists: true,
      repo: site.repo,
      branch: site.baseBranch,
      totalLines: lines.length,
      startLine: from + 1,
      content: lines.slice(from, to).join('\n'),
    }
  },
  toModelOutput: offloadContent({ maxBytes: 60_000 }),
})
