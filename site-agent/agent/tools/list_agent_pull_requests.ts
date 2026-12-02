import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { listAgentPulls } from '../lib/github.ts'

export default defineTool({
  description:
    "List the pull requests this agent opened before: open ones (don't duplicate them), merged ones (that work is done), and closed-unmerged ones (Dallas rejected that idea; don't propose it again unless something changed).",
  inputSchema: z.object({ state: z.enum(['open', 'closed', 'all']).default('all') }),
  async execute({ state }) {
    const pulls = await listAgentPulls(state)
    return {
      open: pulls.filter((p) => p.state === 'open'),
      merged: pulls.filter((p) => p.merged),
      rejected: pulls.filter((p) => p.state === 'closed' && !p.merged),
    }
  },
})
