/**
 * Turns rows of business records into an aggregate profile the model can
 * reason about without ever seeing a name, email, phone, address, or amount.
 * No imports: the tests load this file directly.
 */

type Row = Record<string, unknown>

const PII_COLUMN = /name|email|e-mail|phone|mobile|address|street|zip|postal|city|notes?|comment|signature|ssn|dob|birth/iu
const STATUS_COLUMN = /status|stage|source|type|template|service|package|paid|sent|signed|method|channel/iu
const DATE_COLUMN = /date|created|updated|sent at|paid at|time|_at$|^at$/iu
const KEY_COLUMN = /^(quote|invoice|job)[\s_-]*(number|no|#|id)$|^number$/iu

const isBlank = (value: unknown) => value == null || (typeof value === 'string' && value.trim() === '')

const normalize = (value: unknown) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9@.]/gu, '')

const monthOf = (value: unknown): string | null => {
  const date = new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 7)
}

export type ColumnProfile = {
  column: string
  filledPct: number
  kind: 'personal (values hidden)' | 'category' | 'date' | 'key' | 'other'
  values?: Record<string, number>
  byMonth?: Record<string, number>
  duplicateValues?: number
}

export type DataProfile = {
  rows: number
  columns: ColumnProfile[]
  duplicatePeople: { byEmail: number; byPhone: number }
}

export function profileRows(rows: Row[]): DataProfile {
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  const profiles: ColumnProfile[] = columns.map((column) => {
    const values = rows.map((row) => row[column])
    const filled = values.filter((v) => !isBlank(v))
    const filledPct = rows.length ? Math.round((filled.length / rows.length) * 100) : 0

    if (PII_COLUMN.test(column)) return { column, filledPct, kind: 'personal (values hidden)' }

    if (KEY_COLUMN.test(column)) {
      const seen = new Map<string, number>()
      for (const v of filled) seen.set(normalize(v), (seen.get(normalize(v)) ?? 0) + 1)
      return { column, filledPct, kind: 'key', duplicateValues: [...seen.values()].filter((n) => n > 1).length }
    }

    if (DATE_COLUMN.test(column)) {
      const byMonth: Record<string, number> = {}
      for (const v of filled) {
        const month = monthOf(v)
        if (month) byMonth[month] = (byMonth[month] ?? 0) + 1
      }
      return { column, filledPct, kind: 'date', byMonth }
    }

    const distinct = new Map<string, number>()
    for (const v of filled) {
      const key = String(v).trim().slice(0, 40)
      distinct.set(key, (distinct.get(key) ?? 0) + 1)
    }
    if (STATUS_COLUMN.test(column) || (distinct.size > 0 && distinct.size <= 12 && filled.length >= 5)) {
      // Categories with only one or two rows could single someone out; fold them together.
      const counts: Record<string, number> = {}
      for (const [key, count] of distinct) {
        if (count < 3) counts['(other, fewer than 3 each)'] = (counts['(other, fewer than 3 each)'] ?? 0) + count
        else counts[key] = count
      }
      return { column, filledPct, kind: 'category', values: counts }
    }
    return { column, filledPct, kind: 'other' }
  })

  const dupes = (pattern: RegExp) => {
    const column = columns.find((c) => pattern.test(c))
    if (!column) return 0
    const seen = new Map<string, number>()
    for (const row of rows) {
      const key = normalize(row[column])
      if (key.length > 3) seen.set(key, (seen.get(key) ?? 0) + 1)
    }
    return [...seen.values()].filter((n) => n > 1).length
  }

  return {
    rows: rows.length,
    columns: profiles,
    duplicatePeople: { byEmail: dupes(/email/iu), byPhone: dupes(/phone|mobile/iu) },
  }
}

/** Counts folder names that differ only by case, spacing, or punctuation. */
export function nearDuplicateNames(names: string[]): number {
  const seen = new Map<string, number>()
  for (const name of names) {
    const key = name.toLowerCase().replace(/[^a-z0-9]/gu, '')
    seen.set(key, (seen.get(key) ?? 0) + 1)
  }
  return [...seen.values()].filter((n) => n > 1).length
}
