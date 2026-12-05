/**
 * Pure helpers for the "Sync from preview" Studio tool: compare documents
 * between two datasets, find what a document needs (other documents and
 * assets), and shape documents for writing into the target dataset.
 *
 * No Sanity client here, so it is easy to test.
 */

/** Fields Sanity sets itself; they never count as a content change. */
const SYSTEM_FIELDS = new Set(['_rev', '_updatedAt', '_createdAt'])

export const ASSET_ID_PATTERN = /^(image|file)-[a-f0-9]+(-\d+x\d+)?-[a-z0-9]+$/i

export const isAssetId = (id) => ASSET_ID_PATTERN.test(String(id || ''))

export const isDraftId = (id) => String(id || '').startsWith('drafts.')

export const publishedId = (id) => String(id || '').replace(/^drafts\./, '')

export const draftId = (id) => `drafts.${publishedId(id)}`

/** Documents the tool never moves: Sanity's own system and asset documents. */
export const isSyncableDocument = (doc) =>
  Boolean(doc?._id) &&
  Boolean(doc?._type) &&
  !isDraftId(doc._id) &&
  !doc._id.startsWith('_.') &&
  !doc._type.startsWith('sanity.') &&
  !doc._type.startsWith('system.')

export function stripSystemFields(doc) {
  if (!doc || typeof doc !== 'object') {
    return doc
  }
  const copy = {}
  for (const [key, value] of Object.entries(doc)) {
    if (!SYSTEM_FIELDS.has(key)) {
      copy[key] = value
    }
  }
  return copy
}

/** Stable JSON: object keys sorted, so key order never reads as a change. */
export function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).toSorted()
    return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export const isSameContent = (a, b) =>
  stableStringify(stripSystemFields(a)) === stableStringify(stripSystemFields(b))

/**
 * Every reference in a document, split into asset references and document
 * references. Weak references are listed too: the target may be missing, but
 * copying it keeps the link working.
 */
export function collectReferences(doc) {
  const assets = new Set()
  const documents = new Set()

  const walk = (value) => {
    if (Array.isArray(value)) {
      value.forEach(walk)
      return
    }
    if (!value || typeof value !== 'object') {
      return
    }
    if (typeof value._ref === 'string') {
      const target = publishedId(value._ref)
      if (isAssetId(target)) {
        assets.add(target)
      } else {
        documents.add(target)
      }
    }
    for (const [key, child] of Object.entries(value)) {
      if (key !== '_ref') {
        walk(child)
      }
    }
  }

  walk(doc)
  return { assets, documents }
}

/**
 * Compare source and target documents.
 * @returns {{ id: string, type: string, status: 'new' | 'changed', source: object, target: object | null }[]}
 */
export function diffDocuments(sourceDocs, targetDocs) {
  const targetById = new Map(targetDocs.map((doc) => [doc._id, doc]))
  const rows = []

  for (const source of sourceDocs) {
    if (!isSyncableDocument(source)) {
      continue
    }
    const target = targetById.get(source._id) ?? null
    if (!target) {
      rows.push({ id: source._id, type: source._type, status: 'new', source, target: null })
    } else if (!isSameContent(source, target)) {
      rows.push({ id: source._id, type: source._type, status: 'changed', source, target })
    }
  }

  return rows
}

/**
 * The full set of documents and assets to copy for the chosen documents.
 * A referenced document that is missing from the target is added too, and so
 * on down the chain, so nothing ends up pointing at a document that does not exist.
 *
 * @param {object} options
 * @param {string[]} options.selectedIds documents the person ticked
 * @param {Map<string, object>} options.sourceById every syncable source document
 * @param {Set<string>} options.targetIds published ids already in the target
 * @returns {{ documents: object[], addedForReferences: object[], assetIds: string[], missingReferences: string[] }}
 */
export function planSync({ selectedIds, sourceById, targetIds }) {
  const chosen = new Set(selectedIds)
  const queue = [...selectedIds]
  const included = new Map()
  const assetIds = new Set()
  const missingReferences = new Set()

  while (queue.length) {
    const id = queue.shift()
    if (included.has(id)) {
      continue
    }
    const doc = sourceById.get(id)
    if (!doc) {
      missingReferences.add(id)
      continue
    }
    included.set(id, doc)

    const { assets, documents } = collectReferences(doc)
    assets.forEach((assetId) => assetIds.add(assetId))
    for (const ref of documents) {
      if (!included.has(ref) && !targetIds.has(ref)) {
        queue.push(ref)
      }
    }
  }

  const documents = [...included.values()]
  return {
    documents,
    addedForReferences: documents.filter((doc) => !chosen.has(doc._id)),
    assetIds: [...assetIds],
    missingReferences: [...missingReferences],
  }
}

/**
 * Shape a source document for writing into the target.
 *
 * As a draft, a reference to a document that is not yet published in the
 * target becomes weak with `_strengthenOnPublish`, the same way Studio links
 * to a new document. Publishing in Studio makes it a normal reference again.
 *
 * @param {object} doc source document
 * @param {object} options
 * @param {boolean} options.asDraft write to `drafts.<id>`
 * @param {Set<string>} options.publishedTargetIds published ids in the target
 * @param {Map<string, string>} options.typeById document type by id, for `_strengthenOnPublish`
 * @param {Map<string, string>} [options.assetIdMap] source asset id → target asset id, when they differ
 */
export function prepareForTarget(doc, { asDraft, publishedTargetIds, typeById, assetIdMap = new Map() }) {
  const rewrite = (value) => {
    if (Array.isArray(value)) {
      return value.map(rewrite)
    }
    if (!value || typeof value !== 'object') {
      return value
    }
    const copy = {}
    for (const [key, child] of Object.entries(value)) {
      copy[key] = rewrite(child)
    }
    if (typeof copy._ref === 'string') {
      const target = publishedId(copy._ref)
      if (isAssetId(target)) {
        copy._ref = assetIdMap.get(target) ?? target
      } else if (asDraft && !publishedTargetIds.has(target)) {
        copy._weak = true
        copy._strengthenOnPublish = { type: typeById.get(target) ?? 'document' }
      }
    }
    return copy
  }

  const { _rev, _updatedAt, _createdAt, ...rest } = doc
  const prepared = rewrite(rest)
  prepared._id = asDraft ? draftId(doc._id) : publishedId(doc._id)
  return prepared
}

/** Split a list into chunks, so one transaction never gets too large. */
export function chunk(list, size) {
  const chunks = []
  for (let index = 0; index < list.length; index += size) {
    chunks.push(list.slice(index, index + size))
  }
  return chunks
}

/** A short, human label for a document row. */
export function documentLabel(doc) {
  const slug = typeof doc?.slug === 'string' ? doc.slug : doc?.slug?.current
  return doc?.title || doc?.name || doc?.heading || (slug ? `/${slug}` : '') || doc?._id || 'Untitled'
}
