/**
 * Filters an Almanac Desk task export down to the open tasks about this
 * business. Shared by the agent tool and scripts/sync-almanac-tasks.mjs.
 * No imports: the tests and the sync script load this file directly.
 */

export const DEFAULT_KEYWORDS = [
  'texas solar',
  'tsrp',
  'solar and roofing',
  'roofing pros',
  'kathy',
  'txchristmaslights',
  'christmas lights',
  'austin-leads-platform',
]

export type AlmanacTask = {
  id: string
  title: string
  status?: string
  notes?: string
  due?: string
  requester?: string
  waitingOn?: string
  quadrant?: number
  createdAt?: string
  pullRequest?: string
  doneLooksLike?: string
}

export type SiteTask = Omit<AlmanacTask, 'status'>

export function filterSiteTasks(input: unknown, keywords: string[] = DEFAULT_KEYWORDS): SiteTask[] {
  const tasks: unknown[] = Array.isArray(input)
    ? input
    : Array.isArray((input as { tasks?: unknown[] })?.tasks)
      ? (input as { tasks: unknown[] }).tasks
      : []
  const needles = keywords.map((k) => k.toLowerCase())

  return tasks
    .filter((t): t is AlmanacTask => Boolean(t) && typeof (t as AlmanacTask).title === 'string')
    .filter((t) => (t.status ?? 'open') === 'open')
    .filter((t) => {
      const haystack = `${t.title} ${t.notes ?? ''} ${t.requester ?? ''} ${t.pullRequest ?? ''}`.toLowerCase()
      return needles.some((needle) => haystack.includes(needle))
    })
    .map((t) => ({
      id: t.id,
      title: t.title,
      notes: t.notes ? t.notes.slice(0, 600) : undefined,
      due: t.due,
      requester: t.requester,
      waitingOn: t.waitingOn,
      quadrant: t.quadrant,
      createdAt: t.createdAt,
      pullRequest: t.pullRequest,
      doneLooksLike: t.doneLooksLike,
    }))
}
