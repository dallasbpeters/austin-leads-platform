import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { filterSiteTasks } from '../lib/almanac.ts'
import { config } from '../lib/config.ts'

export default defineTool({
  description:
    "Read Dallas's open Almanac Desk tasks about this business (Texas Solar and Roofing Pros, TSRP, Kathy, Christmas lights). Use them to pick what to work on: an open task the agent can finish in a PR outranks a new idea.",
  inputSchema: z.object({}),
  async execute() {
    if (!config.almanac.url) {
      return {
        configured: false,
        tasks: [],
        note: 'ALMANAC_TASKS_URL is not set. Dallas runs `npm run almanac:sync` in site-agent/ on his Mac to publish the filtered task list.',
      }
    }
    const response = await fetch(config.almanac.url, {
      headers: config.almanac.token ? { Authorization: `Bearer ${config.almanac.token}` } : {},
    })
    if (!response.ok) throw new Error(`Almanac task feed returned ${response.status}.`)
    const payload = (await response.json()) as { syncedAt?: string; tasks?: unknown[] }
    const tasks = filterSiteTasks(payload)
    return { configured: true, syncedAt: payload.syncedAt ?? null, count: tasks.length, tasks }
  },
})
