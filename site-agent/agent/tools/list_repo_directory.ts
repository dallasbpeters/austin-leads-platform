import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { gh, repoPath } from '../lib/github.ts'

export default defineTool({
  description: 'List the files and folders in one directory of the site repository (default branch).',
  inputSchema: z.object({ path: z.string().default('') }),
  async execute({ path }) {
    const clean = path.replace(/^\.?\/+|\/+$/gu, '')
    const entries = await gh<Array<{ name: string; path: string; type: string; size: number }>>(
      repoPath(`/contents/${encodeURI(clean)}?ref=${config.github.baseBranch}`),
    )
    return { path: clean || '/', entries: entries.map((e) => ({ path: e.path, type: e.type, size: e.size })) }
  },
})
