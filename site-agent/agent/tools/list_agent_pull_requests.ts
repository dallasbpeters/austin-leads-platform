import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { listAgentPulls } from '../lib/github.ts'
import { SITES } from '../lib/sites.ts'

export default defineTool({
  description:
    "List the pull requests this agent opened before, across every site: open ones (don't duplicate them), merged ones (that work is done), and closed-unmerged ones (Dallas rejected that idea; don't propose it again unless something changed).",
  inputSchema: z.object({ state: z.enum(['open', 'closed', 'all']).default('all') }),
  async execute({ state }) {
    const results = await Promise.all(
      SITES.map((site) =>
        listAgentPulls(site, state).catch((error: Error) => ({ site: site.id, error: error.message })),
      ),
    )
    const errors = results.filter((r) => !Array.isArray(r))
    const pulls = results.filter(Array.isArray).flat()
    return {
      open: pulls.filter((p) => p.state === 'open'),
      merged: pulls.filter((p) => p.merged),
      rejected: pulls.filter((p) => p.state === 'closed' && !p.merged),
      errors,
    }
  },
})
