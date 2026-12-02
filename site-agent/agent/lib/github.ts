/**
 * Minimal GitHub REST client. The token stays in the app runtime; it is never
 * written to the sandbox or returned to the model.
 */
import { config, USER_AGENT } from './config.ts'

export class GitHubNotConfiguredError extends Error {
  constructor() {
    super('GITHUB_TOKEN is not set, so the agent cannot read the repo or open pull requests. Add it to the Vercel project.')
  }
}

export async function gh<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (!config.github.token) throw new GitHubNotConfiguredError()
  const url = path.startsWith('https://') ? path : `https://api.github.com${path}`
  const response = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${config.github.token}`,
      'User-Agent': USER_AGENT,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  })
  if (!response.ok) {
    const text = await response.text()
    const error = new Error(`GitHub ${init.method ?? 'GET'} ${path} failed: ${response.status} ${text.slice(0, 300)}`)
    ;(error as Error & { status?: number }).status = response.status
    throw error
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const repoPath = (suffix: string) => `/repos/${config.github.repo}${suffix}`

/** Reads a text file from the repo. Returns null when it does not exist. */
export async function readRepoFile(path: string, ref = config.github.baseBranch): Promise<{ content: string; sha: string } | null> {
  try {
    const file = await gh<{ content?: string; encoding?: string; sha: string; type: string }>(
      repoPath(`/contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`),
    )
    if (file.type !== 'file' || file.content == null) return null
    return { content: Buffer.from(file.content, (file.encoding as BufferEncoding) ?? 'base64').toString('utf8'), sha: file.sha }
  } catch (error) {
    if ((error as { status?: number }).status === 404) return null
    throw error
  }
}

export async function ensureLabel(name: string, color: string, description: string): Promise<void> {
  try {
    await gh(repoPath('/labels'), { method: 'POST', body: { name, color, description } })
  } catch (error) {
    if ((error as { status?: number }).status !== 422) throw error // 422 = already exists
  }
}

export type PullSummary = {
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

export async function listAgentPulls(state: 'open' | 'closed' | 'all' = 'all', limit = 30): Promise<PullSummary[]> {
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
  >(repoPath(`/pulls?state=${state}&per_page=100&sort=created&direction=desc`))
  return pulls
    .filter((pr) => pr.head.ref.startsWith('site-agent/') || pr.labels.some((l) => l.name === config.github.prLabel))
    .slice(0, limit)
    .map((pr) => ({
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
