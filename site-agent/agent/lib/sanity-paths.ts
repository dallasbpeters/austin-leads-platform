/**
 * Field paths the agent may change in a Sanity draft, and the helpers that check them.
 * A path looks like `seo.title`, `sections[_key=="a1b2"].body` or `faqs[2].answer`.
 * No imports: the tests load this file directly with Node.
 */

export type PathSegment = { kind: 'field'; name: string } | { kind: 'index'; index: number } | { kind: 'key'; key: string }

const SEGMENT = /^(?:\.?([A-Za-z][A-Za-z0-9_]*)|\[(\d+)\]|\[_key\s*==\s*"([A-Za-z0-9_-]+)"\])/u

/** Fields that would break links, references or the document itself if the agent changed them. */
const BLOCKED_FIELDS = new Set(['slug', 'asset', 'reference'])

export function parsePath(path: string): PathSegment[] | { error: string } {
  const segments: PathSegment[] = []
  let rest = path.trim()
  if (!/^[A-Za-z]/u.test(rest)) return { error: `"${path}" must start with a field name.` }
  while (rest.length > 0) {
    const match = rest.match(SEGMENT)
    if (!match) return { error: `"${path}" is not a path the agent can change. Use fields, [index] or [_key=="..."].` }
    if (match[1] !== undefined) segments.push({ kind: 'field', name: match[1] })
    else if (match[2] !== undefined) segments.push({ kind: 'index', index: Number(match[2]) })
    else segments.push({ kind: 'key', key: match[3] as string })
    rest = rest.slice(match[0].length)
  }
  const blocked = segments.find((s) => s.kind === 'field' && BLOCKED_FIELDS.has(s.name))
  if (blocked && blocked.kind === 'field') return { error: `"${path}" changes \`${blocked.name}\`, which the agent may not touch.` }
  return segments
}

/** The value at `segments`, and whether its parent exists (so a set lands where the agent expects). */
export function resolvePath(doc: unknown, segments: PathSegment[]): { parentExists: boolean; value: unknown } {
  let current: unknown = doc
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i] as PathSegment
    const isLast = i === segments.length - 1
    let next: unknown
    if (segment.kind === 'field') {
      next = current && typeof current === 'object' && !Array.isArray(current) ? (current as Record<string, unknown>)[segment.name] : undefined
      if (!(current && typeof current === 'object' && !Array.isArray(current))) return { parentExists: false, value: undefined }
    } else {
      if (!Array.isArray(current)) return { parentExists: false, value: undefined }
      next = segment.kind === 'index' ? current[segment.index] : current.find((item) => (item as { _key?: string })?._key === segment.key)
      // An array item must already exist: the agent edits items, it doesn't add them by index or key.
      if (next === undefined) return { parentExists: false, value: undefined }
    }
    if (isLast) return { parentExists: true, value: next }
    current = next
  }
  return { parentExists: false, value: undefined }
}

/** Every string inside a value, joined, so the brand checks see the words a reader would see. */
export function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(textOf).join(' ')
  if (value && typeof value === 'object') {
    return Object.entries(value)
      .filter(([key]) => !key.startsWith('_'))
      .map(([, v]) => textOf(v))
      .join(' ')
  }
  return ''
}

/** Sanity needs a `_key` on every object in an array. Adds one where it's missing. */
export function withArrayKeys(value: unknown, makeKey: () => string): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => {
      const inner = withArrayKeys(item, makeKey)
      return inner && typeof inner === 'object' && !Array.isArray(inner) && !('_key' in inner) ? { _key: makeKey(), ...inner } : inner
    })
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withArrayKeys(v, makeKey)]))
  }
  return value
}

/** SEO fields keep their length limits. Returns a problem, or undefined when the value is fine. */
export function seoLengthProblem(path: string, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (/(^|\.)seo\.title$/u.test(path) && (value.length < 30 || value.length > 60)) return `${path} must be 30-60 characters (it is ${value.length}).`
  if (/(^|\.)seo\.description$/u.test(path) && (value.length < 70 || value.length > 160)) return `${path} must be 70-160 characters (it is ${value.length}).`
  return undefined
}
