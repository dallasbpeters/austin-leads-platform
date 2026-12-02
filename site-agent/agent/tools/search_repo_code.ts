import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { gh } from '../lib/github.ts'

export default defineTool({
  description:
    'Search the site repository code on the default branch (GitHub code search). Use plain terms, optionally with qualifiers like "path:src/components" or "extension:jsx". Rate limited to a few searches a minute, so search with intent.',
  inputSchema: z.object({ query: z.string().min(2) }),
  label: { start: ({ query }) => `Search code for ${query}` },
  async execute({ query }) {
    const result = await gh<{ total_count: number; items: Array<{ path: string; text_matches?: Array<{ fragment: string }> }> }>(
      `/search/code?per_page=30&q=${encodeURIComponent(`${query} repo:${config.github.repo}`)}`,
    )
    return {
      total: result.total_count,
      files: result.items.map((item) => item.path),
    }
  },
})
