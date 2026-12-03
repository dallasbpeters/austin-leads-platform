import { defineTool, offloadContent } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { getSite, SITE_IDS } from '../lib/sites.ts'

export default defineTool({
  description: [
    "Run a read-only GROQ query against a site's Sanity dataset (published content only), to read its real copy and SEO fields before judging them.",
    'Works for tsrp, tandra and justice. The portfolio has no CMS; read its content from the repo and the live site.',
    'For tsrp, the `sanity` connection gives richer context; use this tool for the other sites.',
    'Start with a schema survey such as `array::unique(*[]._type)`, then query the types you need, projecting only the fields you need.',
  ].join(' '),
  inputSchema: z.object({
    site: z.enum(SITE_IDS),
    query: z.string().min(3).describe('GROQ, for example *[_type == "page"]{_id, title, "slug": slug.current, seo}[0...20]'),
  }),
  label: { start: ({ site }) => `Read ${site} content from Sanity` },
  async execute({ site: siteId, query }) {
    const site = getSite(siteId)
    if (!site.sanity) return { site: site.id, ok: false, reason: `${site.name} has no Sanity dataset.` }
    const token = process.env[site.sanity.readTokenEnv]?.trim()
    const url = new URL(`https://${site.sanity.projectId}.apicdn.sanity.io/v${config.sanity.apiVersion}/data/query/${site.sanity.dataset}`)
    url.searchParams.set('query', query)
    url.searchParams.set('perspective', 'published')
    const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!response.ok) {
      const hint = token ? '' : ` If the dataset is private, set ${site.sanity.readTokenEnv} on the agent project.`
      return { site: site.id, ok: false, reason: `Sanity returned ${response.status}: ${(await response.text()).slice(0, 200)}${hint}` }
    }
    const { result } = (await response.json()) as { result: unknown }
    return { site: site.id, ok: true, result }
  },
  toModelOutput: offloadContent({ maxBytes: 60_000 }),
})
