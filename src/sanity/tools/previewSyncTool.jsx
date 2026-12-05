import { SyncIcon } from '@sanity/icons/Sync'
import {
  Badge,
  Box,
  Button,
  Card,
  Checkbox,
  Dialog,
  Flex,
  Inline,
  Radio,
  Select,
  Spinner,
  Stack,
  Text,
  TextInput,
} from '@sanity/ui'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useClient, useSchema } from 'sanity'

import { PREVIEW_DATASET } from '../env'
import {
  chunk,
  diffDocuments,
  documentLabel,
  draftId,
  isSyncableDocument,
  planSync,
  prepareForTarget,
} from '../lib/datasetSync'

const API_VERSION = '2025-10-21'

const SYNCABLE_QUERY = `*[
  !(_id in path("drafts.**")) &&
  !(_id in path("_.**")) &&
  !(_type match "sanity.*") &&
  !(_type match "system.*")
]`

const DOCS_PER_TRANSACTION = 50

const STATUS_TONE = { new: 'positive', changed: 'caution' }

/** Copy one asset's file from the source dataset into the target, keeping its id when Sanity allows. */
async function copyAsset({ sourceClient, targetClient, assetId }) {
  const asset = await sourceClient.getDocument(assetId)
  if (!asset?.url) {
    throw new Error(`Image or file ${assetId} has no URL in ${PREVIEW_DATASET}`)
  }
  const response = await fetch(asset.url)
  if (!response.ok) {
    throw new Error(`Could not download ${asset.originalFilename || assetId} (${response.status})`)
  }
  const blob = await response.blob()
  const kind = asset._type === 'sanity.fileAsset' ? 'file' : 'image'
  const uploaded = await targetClient.assets.upload(kind, blob, {
    filename: asset.originalFilename || undefined,
    title: asset.title || undefined,
    description: asset.description || undefined,
  })
  /* The upload only takes the file. Copy alt text and credits set on the asset itself. */
  const extra = {}
  for (const key of ['altText', 'title', 'description', 'creditLine', 'source']) {
    if (asset[key] !== undefined) {
      extra[key] = asset[key]
    }
  }
  if (Object.keys(extra).length) {
    await targetClient.patch(uploaded._id).set(extra).commit()
  }
  return uploaded._id
}

function PreviewSyncTool() {
  const baseClient = useClient({ apiVersion: API_VERSION })
  const targetClient = useMemo(() => baseClient.withConfig({ perspective: 'raw' }), [baseClient])
  const sourceClient = useMemo(
    () => baseClient.withConfig({ dataset: PREVIEW_DATASET, perspective: 'raw', useCdn: false }),
    [baseClient],
  )
  const schema = useSchema()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [rows, setRows] = useState([])
  const [sourceById, setSourceById] = useState(new Map())
  const [targetIds, setTargetIds] = useState(new Set())
  const [targetDraftIds, setTargetDraftIds] = useState(new Set())
  const [selected, setSelected] = useState(new Set())
  const [typeFilter, setTypeFilter] = useState('')
  const [search, setSearch] = useState('')
  const [mode, setMode] = useState('draft')
  const [plan, setPlan] = useState(null)
  const [running, setRunning] = useState(false)
  const [log, setLog] = useState([])

  const addLog = useCallback((line) => setLog((lines) => [...lines, line]), [])

  const fetchState = useCallback(async () => {
    const [sourceDocs, targetDocs, draftIds] = await Promise.all([
      sourceClient.fetch(SYNCABLE_QUERY),
      targetClient.fetch(SYNCABLE_QUERY),
      targetClient.fetch(`*[_id in path("drafts.**")]._id`),
    ])
    return { sourceDocs: sourceDocs.filter(isSyncableDocument), targetDocs, draftIds }
  }, [sourceClient, targetClient])

  const applyState = useCallback(({ sourceDocs, targetDocs, draftIds }) => {
    setSourceById(new Map(sourceDocs.map((doc) => [doc._id, doc])))
    setTargetIds(new Set(targetDocs.map((doc) => doc._id)))
    setTargetDraftIds(new Set(draftIds))
    setRows(diffDocuments(sourceDocs, targetDocs))
    setSelected(new Set())
    setError('')
    setLoading(false)
  }, [])

  const showLoadError = useCallback((loadError) => {
    setError(loadError.message || String(loadError))
    setLoading(false)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      applyState(await fetchState())
    } catch (loadError) {
      showLoadError(loadError)
    }
  }, [applyState, fetchState, showLoadError])

  /* First load; `loading` starts true, so nothing is set before the fetch returns. */
  useEffect(() => {
    let active = true
    fetchState()
      .then((state) => active && applyState(state))
      .catch((loadError) => active && showLoadError(loadError))
    return () => {
      active = false
    }
  }, [applyState, fetchState, showLoadError])

  const types = useMemo(() => [...new Set(rows.map((row) => row.type))].toSorted(), [rows])

  const visibleRows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return rows.filter((row) => {
      if (typeFilter && row.type !== typeFilter) {
        return false
      }
      if (!needle) {
        return true
      }
      return `${documentLabel(row.source)} ${row.id}`.toLowerCase().includes(needle)
    })
  }, [rows, typeFilter, search])

  const knownType = useCallback((type) => Boolean(schema.get(type)), [schema])

  const toggle = (id) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })

  const selectVisible = (checked) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const row of visibleRows) {
        if (!knownType(row.type)) {
          continue
        }
        if (checked) {
          next.add(row.id)
        } else {
          next.delete(row.id)
        }
      }
      return next
    })

  const openConfirm = () => {
    const nextPlan = planSync({ selectedIds: [...selected], sourceById, targetIds })
    const unknownTypes = nextPlan.documents.filter((doc) => !knownType(doc._type))
    const overwrittenDrafts = nextPlan.documents.filter((doc) => targetDraftIds.has(draftId(doc._id)))
    setPlan({ ...nextPlan, unknownTypes, overwrittenDrafts })
  }

  const runSync = async () => {
    if (!plan) {
      return
    }
    setRunning(true)
    setLog([])
    const asDraft = mode === 'draft'
    try {
      /* 1. Images and files the documents use, when production does not have them yet. */
      const existingAssets = new Set(
        plan.assetIds.length ? await targetClient.fetch('*[_id in $ids]._id', { ids: plan.assetIds }) : [],
      )
      const assetIdMap = new Map()
      const missingAssets = plan.assetIds.filter((id) => !existingAssets.has(id))
      for (const [index, assetId] of missingAssets.entries()) {
        addLog(`Copying image or file ${index + 1} of ${missingAssets.length}`)
        const newId = await copyAsset({ sourceClient, targetClient, assetId })
        if (newId !== assetId) {
          assetIdMap.set(assetId, newId)
        }
      }

      /* 2. The documents, in small transactions. */
      const typeById = new Map([...sourceById.values()].map((doc) => [doc._id, doc._type]))
      const prepared = plan.documents.map((doc) =>
        prepareForTarget(doc, { asDraft, publishedTargetIds: targetIds, typeById, assetIdMap }),
      )
      const batches = chunk(prepared, DOCS_PER_TRANSACTION)
      for (const [index, batch] of batches.entries()) {
        addLog(`Saving documents, batch ${index + 1} of ${batches.length}`)
        const transaction = targetClient.transaction()
        batch.forEach((doc) => transaction.createOrReplace(doc))
        // Wait for each batch to be visible, so the reload below sees it.
        await transaction.commit()
      }

      addLog(
        asDraft
          ? `Done. ${prepared.length} documents saved as drafts in production. Publish them in Studio to make them live.`
          : `Done. ${prepared.length} documents published to production.`,
      )
      setPlan(null)
      await load()
    } catch (syncError) {
      addLog(`Stopped: ${syncError.message || String(syncError)}`)
    }
    setRunning(false)
  }

  const selectableVisible = visibleRows.filter((row) => knownType(row.type))
  const allVisibleSelected =
    selectableVisible.length > 0 && selectableVisible.every((row) => selected.has(row.id))

  return (
    <Box padding={4} style={{ maxWidth: 1100, margin: '0 auto' }}>
      <Stack space={4}>
        <Stack space={3}>
          <Text size={4} weight="bold">
            Sync from preview
          </Text>
          <Text muted size={2}>
            Documents that are new or changed in the <code>{PREVIEW_DATASET}</code> dataset. Pick the ones to
            bring into production. Images they use, and documents they link to that production does not have,
            come along too.
          </Text>
        </Stack>

        <Card padding={3} radius={3} tone="transparent" border>
          <Flex gap={3} wrap="wrap" align="center">
            <Inline space={2}>
              <Radio
                checked={mode === 'draft'}
                onChange={() => setMode('draft')}
                id="mode-draft"
                name="mode"
              />
              <Text as="label" htmlFor="mode-draft" size={1}>
                Save as drafts (you publish in Studio)
              </Text>
            </Inline>
            <Inline space={2}>
              <Radio
                checked={mode === 'publish'}
                onChange={() => setMode('publish')}
                id="mode-publish"
                name="mode"
              />
              <Text as="label" htmlFor="mode-publish" size={1}>
                Publish now
              </Text>
            </Inline>
            <Box flex={1} />
            <Button
              icon={SyncIcon}
              mode="ghost"
              text="Refresh"
              onClick={load}
              disabled={loading || running}
            />
          </Flex>
        </Card>

        <Flex gap={2} wrap="wrap">
          <Box flex={1} style={{ minWidth: 220 }}>
            <TextInput
              placeholder="Search by title or id"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
            />
          </Box>
          <Select value={typeFilter} onChange={(event) => setTypeFilter(event.currentTarget.value)}>
            <option value="">All types</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {schema.get(type)?.title || type}
              </option>
            ))}
          </Select>
        </Flex>

        {error ? (
          <Card padding={3} tone="critical" radius={2}>
            <Text size={1}>Could not load: {error}</Text>
          </Card>
        ) : null}

        {loading ? (
          <Flex justify="center" padding={5}>
            <Spinner muted />
          </Flex>
        ) : rows.length === 0 ? (
          <Card padding={4} radius={2} tone="positive">
            <Text size={2}>Production already matches preview. Nothing to sync.</Text>
          </Card>
        ) : (
          <Card radius={2} border>
            <Flex
              padding={3}
              gap={3}
              align="center"
              style={{ borderBottom: '1px solid var(--card-border-color)' }}
            >
              <Checkbox
                checked={allVisibleSelected}
                onChange={(event) => selectVisible(event.currentTarget.checked)}
                aria-label="Select all shown"
              />
              <Text size={1} weight="semibold">
                {visibleRows.length} shown, {selected.size} selected
              </Text>
            </Flex>
            <Stack>
              {visibleRows.map((row) => {
                const supported = knownType(row.type)
                const hasDraft = targetDraftIds.has(draftId(row.id))
                return (
                  <Flex
                    key={row.id}
                    as="label"
                    padding={3}
                    gap={3}
                    align="center"
                    style={{
                      borderBottom: '1px solid var(--card-border-color)',
                      cursor: supported ? 'pointer' : 'default',
                    }}
                  >
                    <Checkbox
                      checked={selected.has(row.id)}
                      disabled={!supported}
                      onChange={() => toggle(row.id)}
                    />
                    <Box flex={1}>
                      <Stack space={2}>
                        <Text size={1} weight="semibold" textOverflow="ellipsis">
                          {documentLabel(row.source)}
                        </Text>
                        <Text size={0} muted textOverflow="ellipsis">
                          {schema.get(row.type)?.title || row.type} · {row.id}
                          {row.source._updatedAt
                            ? ` · edited ${new Date(row.source._updatedAt).toLocaleString()}`
                            : ''}
                        </Text>
                      </Stack>
                    </Box>
                    {hasDraft ? <Badge tone="caution">Production has unpublished edits</Badge> : null}
                    {supported ? null : <Badge tone="critical">Type not in this Studio</Badge>}
                    <Badge tone={STATUS_TONE[row.status]}>{row.status === 'new' ? 'New' : 'Changed'}</Badge>
                  </Flex>
                )
              })}
            </Stack>
          </Card>
        )}

        <Flex justify="flex-end">
          <Button
            tone="primary"
            text={
              mode === 'draft'
                ? `Copy ${selected.size} to production as drafts`
                : `Publish ${selected.size} to production`
            }
            disabled={selected.size === 0 || running || loading}
            onClick={openConfirm}
          />
        </Flex>

        {log.length ? (
          <Card padding={3} radius={2} tone="transparent" border>
            <Stack space={2}>
              {log.map((line, index) => (
                <Text key={index} size={1}>
                  {line}
                </Text>
              ))}
            </Stack>
          </Card>
        ) : null}
      </Stack>

      {plan ? (
        <Dialog
          id="preview-sync-confirm"
          header={mode === 'draft' ? 'Copy to production as drafts?' : 'Publish to production?'}
          onClose={() => (running ? null : setPlan(null))}
          width={1}
          footer={
            <Flex padding={3} gap={2} justify="flex-end">
              <Button mode="ghost" text="Cancel" onClick={() => setPlan(null)} disabled={running} />
              <Button
                tone={mode === 'draft' ? 'primary' : 'critical'}
                text={running ? 'Working…' : mode === 'draft' ? 'Copy as drafts' : 'Publish now'}
                onClick={runSync}
                disabled={running || plan.unknownTypes.length > 0}
              />
            </Flex>
          }
        >
          <Box padding={4}>
            <Stack space={3}>
              <Text size={1}>
                {plan.documents.length} documents and up to {plan.assetIds.length} images or files.
              </Text>
              {plan.addedForReferences.length ? (
                <Text size={1}>
                  Also included, because the chosen documents link to them and production does not have them:{' '}
                  {plan.addedForReferences.map(documentLabel).join(', ')}.
                </Text>
              ) : null}
              {plan.overwrittenDrafts.length ? (
                <Card padding={3} tone="caution" radius={2}>
                  <Text size={1}>
                    {mode === 'draft'
                      ? 'These have unpublished edits in production, and the copy replaces those edits: '
                      : 'These have unpublished edits in production. The published version changes, and the old draft stays: '}
                    {plan.overwrittenDrafts.map(documentLabel).join(', ')}.
                  </Text>
                </Card>
              ) : null}
              {plan.missingReferences.length ? (
                <Card padding={3} tone="caution" radius={2}>
                  <Text size={1}>
                    Some links point to documents that exist in neither dataset:{' '}
                    {plan.missingReferences.join(', ')}.
                  </Text>
                </Card>
              ) : null}
              {plan.unknownTypes.length ? (
                <Card padding={3} tone="critical" radius={2}>
                  <Text size={1}>
                    This Studio has no schema for{' '}
                    {[...new Set(plan.unknownTypes.map((doc) => doc._type))].join(', ')}. Merge and deploy the
                    code for those types first.
                  </Text>
                </Card>
              ) : null}
              {mode === 'publish' ? (
                <Text size={1} weight="semibold">
                  Publishing changes the live site right away.
                </Text>
              ) : null}
            </Stack>
          </Box>
        </Dialog>
      ) : null}
    </Box>
  )
}

export function previewSyncTool() {
  return {
    name: 'preview-sync',
    title: 'Sync from preview',
    icon: SyncIcon,
    component: PreviewSyncTool,
  }
}

/** Only administrators on the production Studio get the tool. */
export function canUsePreviewSync({ dataset, currentUser }) {
  return (
    dataset === 'production' && Boolean(currentUser?.roles?.some((role) => role.name === 'administrator'))
  )
}
