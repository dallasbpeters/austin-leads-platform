import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { findBrandRuleHits } from '../lib/brand-rules.ts'
import { config } from '../lib/config.ts'
import { sanityMutate, sanityQuery } from '../lib/sanity.ts'

const SYSTEM_FIELDS = new Set(['_rev', '_createdAt', '_updatedAt'])

export default defineTool({
  description: [
    "TSRP site only. Save a better meta title and/or meta description on a Sanity page as an UNPUBLISHED DRAFT. Dallas or Kathy reviews it in Studio and publishes it; the live site does not change until then.",
    'Only the `seo.title` and `seo.description` fields can be changed. Use the Sanity connection to find the document id first.',
    'Titles: 30-60 characters, lead with the service and the city. Descriptions: 70-160 characters, plain words, says what the homeowner gets.',
  ].join(' '),
  inputSchema: z.object({
    documentId: z.string().min(3).describe('Published document id, without the "drafts." prefix.'),
    seoTitle: z.string().min(30).max(60).optional(),
    seoDescription: z.string().min(70).max(160).optional(),
    reason: z.string().min(10).describe('One sentence for the report: why this is better.'),
  }),
  label: { start: ({ documentId }) => `Draft SEO fields for ${documentId}` },
  async execute({ documentId, seoTitle, seoDescription, reason }) {
    if (!seoTitle && !seoDescription) throw new Error('Pass seoTitle, seoDescription, or both.')
    const hits = findBrandRuleHits(`${seoTitle ?? ''} ${seoDescription ?? ''}`)
    if (hits.length > 0) return { saved: false, problems: hits.map((h) => `Breaks the ${h.rule} rule: "${h.match}"`) }

    const id = documentId.replace(/^drafts\./u, '')
    const published = await sanityQuery<Record<string, unknown> | null>('*[_id == $id][0]', { id }, 'published')
    if (!published) return { saved: false, problems: [`No published document "${id}".`] }
    if (!['page', 'post', 'servicePage', 'locationPage'].includes(String(published._type))) {
      return { saved: false, problems: [`"${id}" is a ${String(published._type)}, not a page-like document with SEO fields.`] }
    }
    const existingDraft = await sanityQuery<{ _id: string } | null>('*[_id == $id][0]{_id}', { id: `drafts.${id}` }, 'raw')

    const copy = Object.fromEntries(Object.entries(published).filter(([key]) => !SYSTEM_FIELDS.has(key)))
    const set: Record<string, string> = {}
    if (seoTitle) set['seo.title'] = seoTitle
    if (seoDescription) set['seo.description'] = seoDescription

    await sanityMutate([
      { createIfNotExists: { ...copy, _id: `drafts.${id}` } },
      { patch: { id: `drafts.${id}`, setIfMissing: { seo: {} }, set } },
    ])

    const before = (published.seo ?? {}) as { title?: string; description?: string }
    return {
      saved: true,
      draftId: `drafts.${id}`,
      mergedIntoExistingDraft: Boolean(existingDraft),
      studioUrl: `${config.sanity.studioUrl}/intent/edit/id=${id};type=${String(published._type)}`,
      before: { title: before.title ?? null, description: before.description ?? null },
      after: { title: seoTitle ?? before.title ?? null, description: seoDescription ?? before.description ?? null },
      reason,
    }
  },
})
