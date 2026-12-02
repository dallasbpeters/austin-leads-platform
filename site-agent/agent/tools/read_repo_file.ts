import { defineTool, offloadContent } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { readRepoFile } from '../lib/github.ts'

export default defineTool({
  description:
    'Read a text file from the site repository (default branch). Always read a file before proposing a change to it. Paths are repo-relative, such as "src/components/hero.jsx" or "DESIGN.md".',
  inputSchema: z.object({
    path: z.string().min(1),
    startLine: z.number().int().min(1).optional(),
    endLine: z.number().int().min(1).optional(),
  }),
  label: { start: ({ path }) => `Read ${path}` },
  async execute({ path, startLine, endLine }) {
    const file = await readRepoFile(path.replace(/^\.?\/+/u, ''))
    if (!file) return { path, exists: false }
    const lines = file.content.split('\n')
    const from = (startLine ?? 1) - 1
    const to = endLine ?? lines.length
    return {
      path,
      exists: true,
      branch: config.github.baseBranch,
      totalLines: lines.length,
      startLine: from + 1,
      content: lines.slice(from, to).join('\n'),
    }
  },
  toModelOutput: offloadContent({ maxBytes: 60_000 }),
})
