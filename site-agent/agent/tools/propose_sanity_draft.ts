import { randomUUID } from 'node:crypto'

import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { addsTaxCreditMention, findBrandRuleHits } from '../lib/brand-rules.ts'
import { sanityMutate, sanityQuery, studioLink } from '../lib/sanity.ts'
import { parsePath, resolvePath, seoLengthProblem, textOf, withArrayKeys } from '../lib/sanity-paths.ts'
import { addedBannedPatterns, getSite, SITE_IDS, TAX_CREDIT_SITE } from '../lib/sites.ts'

const SYSTEM_FIELDS = new Set(['_rev', '_createdAt', '_updatedAt'])
const MAX_VALUE_BYTES = 20_000
const MAX_CHANGES = 12
const SANITY_SITES = SITE_IDS.filter((id) => getSite(id).sanity) as [string, ...string[]]

const newKey = () => randomUUID().replace(/-/gu, '').slice(0, 12)

export default defineTool({
  description: [
    "Save content changes to one Sanity document as an UNPUBLISHED DRAFT on tsrp, tandra or justice. Nothing goes live: Dallas or Kathy reviews the draft in Studio and publishes it.",
    'Use it for copy, headings, FAQs, section text and SEO fields. Read the document first (the `sanity` connection for tsrp, `query_site_content` for the others) and copy exact field paths and `_key`s from it.',
    'Each change sets one field path, e.g. `seo.title`, `body`, `sections[_key=="a1b2"].heading` or `faqs[_key=="c3d4"].answer`. The value is the complete new value for that field: a string, or for rich text the full array of Portable Text blocks.',
    'You can edit existing fields and array items, not add new array items or change `slug`, images or references. SEO titles stay 30-60 characters and descriptions 70-160. Brand rules are checked: on tsrp the expired federal tax credit and hype words are refused.',
    'If the document already has a draft, your changes are added to it.',
  ].join(' '),
  inputSchema: z.object({
    site: z.enum(SANITY_SITES).describe('Which site: tsrp, tandra or justice.'),
    documentId: z.string().min(3).describe('Published document id, without the "drafts." prefix.'),
    changes: z
      .array(
        z.object({
          path: z.string().min(1).describe('Field path in the document, e.g. sections[_key=="a1b2"].heading'),
          value: z.unknown().describe('The complete new value for that field.'),
        }),
      )
      .min(1)
      .max(MAX_CHANGES),
    reason: z.string().min(10).describe('One or two sentences for the report: what changed and why it is better.'),
  }),
  label: { start: ({ site, documentId }) => `Save a Sanity draft on ${site}: ${documentId}` },
  async execute({ site: siteId, documentId, changes, reason }) {
    const site = getSite(siteId)
    const id = documentId.replace(/^drafts\./u, '')

    const published = await sanityQuery<Record<string, unknown> | null>(site, '*[_id == $id][0]', { id }, 'published')
    if (!published) return { saved: false, problems: [`No published document "${id}" on ${site.name}.`] }
    const type = String(published._type)
    if (/^(sanity|system)\./u.test(type)) return { saved: false, problems: [`"${id}" is a system document (${type}).`] }

    const existingDraft = await sanityQuery<Record<string, unknown> | null>(site, '*[_id == $id][0]', { id: `drafts.${id}` }, 'raw')
    // Edits stack on the current draft when there is one, so the checks compare against what a reviewer will see.
    const current = existingDraft ?? published

    const problems: string[] = []
    const set: Record<string, unknown> = {}
    const diffs: Array<{ path: string; before: unknown; after: unknown }> = []
    for (const change of changes) {
      const segments = parsePath(change.path)
      if ('error' in segments) {
        problems.push(segments.error)
        continue
      }
      const { parentExists, value: before } = resolvePath(current, segments)
      if (!parentExists) {
        problems.push(`${change.path} doesn't exist in "${id}". Read the document and copy the path and _key exactly.`)
        continue
      }
      if (change.value === undefined || change.value === null) {
        problems.push(`${change.path}: pass the new value. The agent doesn't delete fields.`)
        continue
      }
      if (Buffer.byteLength(JSON.stringify(change.value)) > MAX_VALUE_BYTES) {
        problems.push(`${change.path} is over ${MAX_VALUE_BYTES / 1000} KB.`)
        continue
      }
      const length = seoLengthProblem(change.path, change.value)
      if (length) {
        problems.push(length)
        continue
      }
      const beforeText = textOf(before)
      const afterText = textOf(change.value)
      if (afterText === beforeText && JSON.stringify(before) === JSON.stringify(change.value)) {
        problems.push(`${change.path} is unchanged; drop it.`)
        continue
      }
      const banned = addedBannedPatterns(site, beforeText, afterText)
      if (banned.length > 0) {
        problems.push(`${change.path} breaks ${site.name}'s rules: ${banned.join(' ')}`)
        continue
      }
      if (site.id === TAX_CREDIT_SITE) {
        if (addsTaxCreditMention(beforeText, afterText)) {
          problems.push(`${change.path} adds a federal solar tax credit mention. That credit expired December 31, 2025 and must not appear.`)
          continue
        }
        const beforeHype = new Set(findBrandRuleHits(beforeText).filter((h) => h.rule === 'hype-word').map((h) => h.match.toLowerCase()))
        const newHype = findBrandRuleHits(afterText).filter((h) => h.rule === 'hype-word' && !beforeHype.has(h.match.toLowerCase()))
        if (newHype.length > 0) {
          problems.push(`${change.path} adds hype words: ${newHype.map((h) => `"${h.match}"`).join(', ')}.`)
          continue
        }
      }
      const value = withArrayKeys(change.value, newKey)
      set[change.path] = value
      diffs.push({ path: change.path, before: before ?? null, after: value })
    }
    if (problems.length > 0) return { saved: false, problems }

    const copy = Object.fromEntries(Object.entries(published).filter(([key]) => !SYSTEM_FIELDS.has(key)))
    await sanityMutate(site, [
      { createIfNotExists: { ...copy, _id: `drafts.${id}` } },
      { patch: { id: `drafts.${id}`, set } },
    ])

    const title = typeof current.title === 'string' ? current.title : typeof current.name === 'string' ? current.name : id
    return {
      saved: true,
      published: false,
      site: site.id,
      document: title,
      documentType: type,
      draftId: `drafts.${id}`,
      addedToExistingDraft: Boolean(existingDraft),
      studioUrl: studioLink(site, id, type) ?? null,
      changes: diffs,
      reason,
      note: 'Unpublished draft. The live site does not change until someone publishes it in Studio. List it in file_run_report `sanityDrafts`.',
    }
  },
})
