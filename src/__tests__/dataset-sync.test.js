import { describe, expect, it } from 'vitest'

import {
  chunk,
  collectReferences,
  diffDocuments,
  documentLabel,
  isSyncableDocument,
  planSync,
  prepareForTarget,
} from '../sanity/lib/datasetSync'

const IMAGE = 'image-abc123-800x600-jpg'

const page = (id, extra = {}) => ({
  _id: id,
  _type: 'page',
  _rev: 'r1',
  _updatedAt: '2026-12-01',
  title: id,
  ...extra,
})

describe(isSyncableDocument, () => {
  it('skips drafts, system documents, and assets', () => {
    expect(isSyncableDocument(page('a'))).toBeTruthy()
    expect(isSyncableDocument(page('drafts.a'))).toBeFalsy()
    expect(isSyncableDocument({ _id: '_.groups.x', _type: 'system.group' })).toBeFalsy()
    expect(isSyncableDocument({ _id: IMAGE, _type: 'sanity.imageAsset' })).toBeFalsy()
  })
})

describe(diffDocuments, () => {
  it('marks new and changed documents, and ignores system fields and key order', () => {
    const source = [page('same', { b: 1, a: 2 }), page('changed', { body: 'new' }), page('new')]
    const target = [
      { ...page('same', { a: 2, b: 1 }), _rev: 'other', _updatedAt: '2020-01-01' },
      page('changed', { body: 'old' }),
    ]
    const rows = diffDocuments(source, target)
    expect(rows.map((row) => [row.id, row.status])).toStrictEqual([
      ['changed', 'changed'],
      ['new', 'new'],
    ])
  })
})

describe(collectReferences, () => {
  it('splits asset and document references, including draft refs', () => {
    const doc = page('a', {
      image: { asset: { _ref: IMAGE } },
      sections: [{ link: { _ref: 'drafts.b' } }, { site: { _ref: 'site-1', _weak: true } }],
    })
    const { assets, documents } = collectReferences(doc)
    expect([...assets]).toStrictEqual([IMAGE])
    expect([...documents].toSorted()).toStrictEqual(['b', 'site-1'])
  })
})

describe(planSync, () => {
  it('adds referenced documents missing from the target, but not ones already there', () => {
    const sourceById = new Map(
      [
        page('a', { next: { _ref: 'b' }, site: { _ref: 'site' } }),
        page('b', { next: { _ref: 'c' }, image: { asset: { _ref: IMAGE } } }),
        page('c'),
        page('site'),
      ].map((doc) => [doc._id, doc]),
    )
    const plan = planSync({ selectedIds: ['a'], sourceById, targetIds: new Set(['site']) })
    expect(plan.documents.map((doc) => doc._id)).toStrictEqual(['a', 'b', 'c'])
    expect(plan.addedForReferences.map((doc) => doc._id)).toStrictEqual(['b', 'c'])
    expect(plan.assetIds).toStrictEqual([IMAGE])
    expect(plan.missingReferences).toStrictEqual([])
  })

  it('reports references that exist in neither dataset', () => {
    const sourceById = new Map([['a', page('a', { gone: { _ref: 'ghost' } })]])
    const plan = planSync({ selectedIds: ['a'], sourceById, targetIds: new Set() })
    expect(plan.missingReferences).toStrictEqual(['ghost'])
  })
})

describe(prepareForTarget, () => {
  const doc = page('a', {
    _createdAt: '2026-01-01',
    link: { _type: 'reference', _ref: 'b' },
    site: { _type: 'reference', _ref: 'site' },
    image: { asset: { _ref: IMAGE } },
  })
  const typeById = new Map([['b', 'post']])

  it('writes a draft and softens references to documents not yet published', () => {
    const out = prepareForTarget(doc, { asDraft: true, publishedTargetIds: new Set(['site']), typeById })
    expect(out._id).toBe('drafts.a')
    expect([out._rev, out._createdAt]).toStrictEqual([undefined, undefined])
    expect(out.link).toStrictEqual({
      _type: 'reference',
      _ref: 'b',
      _weak: true,
      _strengthenOnPublish: { type: 'post' },
    })
    expect(out.site).toStrictEqual({ _type: 'reference', _ref: 'site' })
    expect(out.image.asset._ref).toBe(IMAGE)
  })

  it('keeps references strong when publishing, and maps asset ids', () => {
    const out = prepareForTarget(doc, {
      asDraft: false,
      publishedTargetIds: new Set(),
      typeById,
      assetIdMap: new Map([[IMAGE, 'image-def456-800x600-jpg']]),
    })
    expect(out._id).toBe('a')
    expect(out.link._weak).toBeUndefined()
    expect(out.image.asset._ref).toBe('image-def456-800x600-jpg')
  })
})

describe('chunk and documentLabel', () => {
  it('chunks lists and labels documents', () => {
    expect(chunk([1, 2, 3], 2)).toStrictEqual([[1, 2], [3]])
    expect(documentLabel({ _id: 'x', slug: { current: 'roofing' } })).toBe('/roofing')
    expect(documentLabel({ _id: 'x', title: 'Solar' })).toBe('Solar')
  })
})
