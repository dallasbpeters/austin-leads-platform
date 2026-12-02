/**
 * Which repository files the agent may change in a pull request.
 * Anything touching secrets, auth, the database, CI, dependencies, or the
 * agent itself stays human-only. No imports: tests load this file directly.
 */

const BLOCKED: RegExp[] = [
  /(^|\/)\.env/iu, // any env file
  /secret|credential|private[-_]?key/iu,
  /^\.github\//u, // CI and workflows
  /^\.husky\//u,
  /^site-agent\//u, // the agent never edits itself
  /(^|\/)migrations\//u,
  /^src\/lib\/db\//u,
  /^src\/lib\/auth\//u,
  /^src\/auth\.js$/u,
  /^src\/proxy\.js$/u,
  /(^|\/)package\.json$/u,
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/u,
  /^pnpm-workspace\.yaml$/u,
  /^patches\//u,
  /^next\.config\.mjs$/u,
  /^vercel\.(json|ts)$/u,
  /^railway\.toml$/u,
  /^services\//u,
  /\.(png|jpe?g|gif|webp|avif|ico|mp4|mov|webm|woff2?|ttf|otf|pdf|zip)$/iu,
]

export const MAX_FILES_PER_PR = 12
export const MAX_FILE_BYTES = 200_000

export function checkPath(path: string, extraBlocked: RegExp[] = []): string | null {
  const normalized = path.replace(/^\.?\/+/u, '')
  if (normalized.includes('..')) return 'Paths may not contain "..".'
  if (!normalized) return 'Empty path.'
  const blocked = [...BLOCKED, ...extraBlocked].find((pattern) => pattern.test(normalized))
  return blocked ? `"${normalized}" is a protected path. Leave it for a person and mention it in the report.` : null
}

export function normalizePath(path: string): string {
  return path.replace(/^\.?\/+/u, '')
}

/** A safe, readable branch name: site-agent/2026-12-07-meta-descriptions */
export function branchName(slug: string, date = new Date()): string {
  const day = date.toISOString().slice(0, 10)
  const clean = slug
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
    .slice(0, 48)
  return `site-agent/${day}-${clean || 'update'}`
}
