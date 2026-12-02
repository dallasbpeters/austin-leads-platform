import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { gh, repoPath } from '../lib/github.ts'
import { getSite, SITE_IDS } from '../lib/sites.ts'

export default defineTool({
  description:
    "Read the agent's most recent run report for one site (the latest issue labeled site-agent-report in that site's repo), to compare this run's scores against last time and avoid repeating the same recommendations.",
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
  }),
  async execute({ site: siteId }) {
    const site = getSite(siteId)
    const issues = await gh<Array<{ number: number; title: string; html_url: string; created_at: string; body: string | null }>>(
      site,
      repoPath(site, `/issues?state=all&labels=${config.github.reportLabel}&per_page=1&sort=created&direction=desc`),
    )
    const last = issues[0]
    if (!last) return { site: site.id, found: false }
    return {
      site: site.id,
      found: true,
      number: last.number,
      title: last.title,
      url: last.html_url,
      createdAt: last.created_at,
      body: (last.body ?? '').slice(0, 15_000),
    }
  },
})
