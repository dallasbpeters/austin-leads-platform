import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { gh, repoPath } from '../lib/github.ts'

export default defineTool({
  description:
    "Read the agent's most recent run report (the latest issue labeled site-agent-report), to compare this run's scores against last time and avoid repeating the same recommendations.",
  inputSchema: z.object({}),
  async execute() {
    const issues = await gh<Array<{ number: number; title: string; html_url: string; created_at: string; body: string | null }>>(
      repoPath(`/issues?state=all&labels=${config.github.reportLabel}&per_page=1&sort=created&direction=desc`),
    )
    const last = issues[0]
    if (!last) return { found: false }
    return { found: true, number: last.number, title: last.title, url: last.html_url, createdAt: last.created_at, body: (last.body ?? '').slice(0, 20_000) }
  },
})
