/**
 * Minimal GitHub REST client. Tokens stay in the app runtime; they are never
 * written to the sandbox or returned to the model. Every call is scoped to one
 * site's repo, with that site's token.
 */
import { config, USER_AGENT } from './config.ts'
import { type Site } from './sites.ts'

export class GitHubNotConfiguredError extends Error {
  constructor(site: Site) {
    super(
      `${site.githubTokenEnv} is not set, so the agent cannot read ${site.repo} or open pull requests there. Add it to the Vercel project.`,
    )
  }
}

const tokenFor = (site: Site) => process.env[site.githubTokenEnv]?.trim() || undefined

export async function gh<T = unknown>(site: Site, path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = tokenFor(site)
  if (!token) throw new GitHubNotConfiguredError(site)
  const url = path.startsWith('https://') ? path : `https://api.github.com${path}`
  const response = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
  if (!response.ok) {
    const text = await response.text()
    const error = new Error(`GitHub ${init.method ?? 'GET'} ${site.repo}${path.replace(/^\/repos\/[^/]+\/[^/]+/u, '')} failed: ${response.status} ${text.slice(0, 300)}`)
    ;(error as Error & { status?: number }).status = response.status
    throw error
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const repoPath = (site: Site, suffix: string) => `/repos/${site.repo}${suffix}`

/** Reads a text file from the site's repo. Returns null when it does not exist. */
export async function readRepoFile(site: Site, path: string, ref = site.baseBranch): Promise<{ content: string; sha: string } | null> {
  try {
    const file = await gh<{ content?: string; encoding?: string; sha: string; type: string }>(
      site,
      repoPath(site, `/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`),
    )
    if (file.type !== 'file' || file.content == null) return null
    return { content: Buffer.from(file.content, (file.encoding as BufferEncoding) ?? 'base64').toString('utf8'), sha: file.sha }
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null
    throw error
  }
}

export async function ensureLabel(site: Site, name: string, color: string, description: string): Promise<void> {
  try {
    await gh(site, repoPath(site, '/labels'), { method: 'POST', body: { name, color, description } })
  } catch (error) {
    if ((error as { status?: number }).status !== 422) throw error // 422 = already exists
  }
}

export type PullSummary = {
  site: string
  number: number
  title: string
  state: string
  merged: boolean
  url: string
  branch: string
  createdAt: string
  closedAt: string | null
  body: string
}

export async function listAgentPulls(site: Site, state: 'open' | 'closed' | 'all' = 'all', limit = 30): Promise<PullSummary[]> {
  const pulls = await gh<
    Array<{
      number: number
      title: string
      state: string
      merged_at: string | null
      html_url: string
      head: { ref: string }
      created_at: string
      closed_at: string | null
      body: string | null
      labels: Array<{ name: string }>
    }>
  >(site, repoPath(site, `/pulls?state=${state}&per_page=100&sort=created&direction=desc`))
  return pulls
    .filter((pr) => pr.head.ref.startsWith('site-agent/') || pr.labels.some((l) => l.name === config.github.prLabel))
    .slice(0, limit)
    .map((pr) => ({
      site: site.id,
      number: pr.number,
      title: pr.title,
      state: pr.state,
      merged: Boolean(pr.merged_at),
      url: pr.html_url,
      branch: pr.head.ref,
      createdAt: pr.created_at,
      closedAt: pr.closed_at,
      body: (pr.body ?? '').slice(0, 400),
    }))
}
