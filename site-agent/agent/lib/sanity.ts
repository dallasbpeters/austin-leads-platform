/** Sanity HTTP API helpers for the SEO draft tool. */
import { config } from './config.ts'

const base = () => `https://${config.sanity.projectId}.api.sanity.io/v${config.sanity.apiVersion}`

export async function sanityQuery<T>(query: string, params: Record<string, unknown>, perspective: 'raw' | 'published' = 'raw'): Promise<T> {
  const token = config.sanity.writeToken ?? config.sanity.readToken
  const url = new URL(`${base()}/data/query/${config.sanity.dataset}`)
  url.searchParams.set('query', query)
  url.searchParams.set('perspective', perspective)
  for (const [key, value] of Object.entries(params)) url.searchParams.set(`$${key}`, JSON.stringify(value))
  const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!response.ok) throw new Error(`Sanity query failed: ${response.status} ${(await response.text()).slice(0, 300)}`)
  return ((await response.json()) as { result: T }).result
}

export async function sanityMutate(mutations: unknown[]): Promise<unknown> {
  if (!config.sanity.writeToken) throw new Error('SANITY_API_WRITE_TOKEN is not set, so the agent cannot save Sanity drafts.')
  const response = await fetch(`${base()}/data/mutate/${config.sanity.dataset}?returnIds=true&visibility=sync`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.sanity.writeToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mutations }),
  })
  if (!response.ok) throw new Error(`Sanity mutate failed: ${response.status} ${(await response.text()).slice(0, 300)}`)
  return response.json()
}
