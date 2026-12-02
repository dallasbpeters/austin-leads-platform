#!/usr/bin/env node
/**
 * Publishes Dallas's open Almanac Desk tasks about this business so the
 * deployed agent can read them. Run on the Mac where Almanac Desk lives:
 *
 *   ALMANAC_TASKS_FILE=~/path/to/tasks.json BLOB_READ_WRITE_TOKEN=... npm run almanac:sync
 *
 * Only open tasks that match the site keywords leave the machine, with notes
 * cut to 600 characters. Pass --dry-run to print what would be published.
 * The first upload prints a URL: set it as ALMANAC_TASKS_URL on the agent's
 * Vercel project. Later uploads overwrite the same file at the same URL.
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'

import { filterSiteTasks } from '../agent/lib/almanac.ts'

const dryRun = process.argv.includes('--dry-run')
const file = (process.env.ALMANAC_TASKS_FILE ?? '').replace(/^~(?=\/)/u, homedir())
if (!file) {
  console.error('Set ALMANAC_TASKS_FILE to the path of Almanac Desk\'s tasks.json.')
  process.exit(1)
}

const keywords = process.env.ALMANAC_TASK_KEYWORDS?.split(',').map((k) => k.trim()).filter(Boolean)
const tasks = filterSiteTasks(JSON.parse(await readFile(file, 'utf8')), keywords?.length ? keywords : undefined)
const payload = { syncedAt: new Date().toISOString(), tasks }

if (dryRun) {
  console.log(JSON.stringify(payload, null, 2))
  console.log(`\n${tasks.length} task(s) would be published.`)
  process.exit(0)
}

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('Set BLOB_READ_WRITE_TOKEN (from the Vercel Blob store connected to the agent project).')
  process.exit(1)
}

const { put } = await import('@vercel/blob')
const blob = await put('almanac/site-tasks.json', JSON.stringify(payload), {
  access: 'public',
  contentType: 'application/json',
  addRandomSuffix: false,
  allowOverwrite: true,
  cacheControlMaxAge: 60,
})
console.log(`Published ${tasks.length} task(s).`)
console.log(`ALMANAC_TASKS_URL=${blob.url}`)
