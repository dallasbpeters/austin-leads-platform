import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { SITES } from '../lib/sites.ts'

export default defineTool({
  description:
    'List the sites you look after, with each one\'s live URL, repo, CMS, rules files, hard rules, and PR limits. Call it at the start of every run, and follow each site\'s rules for anything you change or write on that site.',
  inputSchema: z.object({}),
  async execute() {
    return {
      sites: SITES.map((s) => ({
        id: s.id,
        name: s.name,
        url: s.url,
        repo: s.repo,
        publicRepo: s.publicRepo,
        cms: s.sanity ? `Sanity ${s.sanity.projectId}/${s.sanity.dataset}` : 'none (content in the repo or its own database)',
        rulesFiles: s.rulesFiles,
        rules: s.rules,
        githubConfigured: Boolean(process.env[s.githubTokenEnv]?.trim()),
        sanityDrafts: Boolean(s.sanity && process.env[s.sanity.writeTokenEnv]?.trim()),
        prsPerRun: s.prsPerRun,
        maxOpenPrs: s.maxOpenPrs,
      })),
    }
  },
})
