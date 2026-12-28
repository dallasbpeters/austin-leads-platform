/** Sanity HTTP API helpers for the draft tool. Every call is scoped to one site's dataset and tokens. */
import { config } from './config.ts'
import { type Site } from './sites.ts'

type SanitySite = NonNullable<Site['sanity']>

const sanityOf = (site: Site): SanitySite => {
  if (!site.sanity) throw new Error(`${site.name} has no Sanity dataset.`)
  return site.sanity
}
const tokenOf = (name: string) => process.env[name]?.trim() || undefined
const base = (s: SanitySite) => `https://${s.projectId}.api.sanity.io/v${config.sanity.apiVersion}`

export async function sanityQuery<T>(
  site: Site,
  query: string,
  params: Record<string, unknown>,
  perspective: 'raw' | 'published' = 'raw',
): Promise<T> {
  const s = sanityOf(site)
  const token = tokenOf(s.writeTokenEnv) ?? tokenOf(s.readTokenEnv)
  const url = new URL(`${base(s)}/data/query/${s.dataset}`)
  url.searchParams.set('query', query)
  url.searchParams.set('perspective', perspective)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(`$${key}`, JSON.stringify(value))
  const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!response.ok) throw new Error(`Sanity query on ${site.name} failed: ${response.status} ${(await response.text()).slice(0, 300)}`)
  return ((await response.json()) as { result: T }).result
}

export function canWriteDrafts(site: Site): boolean {
  return Boolean(site.sanity && tokenOf(site.sanity.writeTokenEnv))
}

export async function sanityMutate(site: Site, mutations: unknown[]): Promise<unknown> {
  const s = sanityOf(site)
  const token = tokenOf(s.writeTokenEnv)
  if (!token) throw new Error(`${s.writeTokenEnv} is not set, so the agent cannot save Sanity drafts on ${site.name}. Add an Editor token to the Vercel project.`)
  const response = await fetch(`${base(s)}/data/mutate/${s.dataset}?returnIds=true&visibility=sync`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mutations }),
  })
  if (!response.ok) throw new Error(`Sanity mutate on ${site.name} failed: ${response.status} ${(await response.text()).slice(0, 300)}`)
  return response.json()
}

/** A link that opens the document in the site's Studio, when the Studio's URL is known. */
export function studioLink(site: Site, id: string, type: string): string | undefined {
  const studio = site.sanity?.studioUrl?.replace(/\/$/u, '')
  return studio ? `${studio}/intent/edit/id=${id};type=${type}` : undefined
}
