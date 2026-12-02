import { defineMcpClientConnection } from 'eve/connections'

/**
 * Sanity Context (Agent Context MCP): read-only GROQ access to the site's
 * pages, sections, guides, FAQs, service areas and settings, plus the schema.
 * The same endpoint powers POST /api/chat in the site; it reuses its env vars.
 */
export default defineMcpClientConnection({
  url: process.env.SANITY_CONTEXT_MCP_URL ?? 'https://api.sanity.io/v2026-03-03/agent-context/xuhfhjna/production',
  description:
    "The site's content in Sanity: every page and its sections (heroes, FAQs, guides, costs, service areas, testimonials, CTAs), each page's SEO fields, and the content schema. Read it before judging or changing any page's copy or metadata.",
  auth: {
    principalType: 'app',
    getToken: async () => {
      const token = process.env.SANITY_CONTEXT_ORG_TOKEN ?? process.env.SANITY_API_READ_TOKEN
      if (!token) throw new Error('Set SANITY_CONTEXT_ORG_TOKEN (or SANITY_API_READ_TOKEN) to read Sanity.')
      return { token }
    },
  },
  tools: { block: ['initial_context'] },
})
