import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

import { filterSiteTasks } from '../agent/lib/almanac.ts'
import { addsTaxCreditMention, findBrandRuleHits } from '../agent/lib/brand-rules.ts'
import { branchName, checkPath } from '../agent/lib/path-guard.ts'
import { auditHtml } from '../agent/lib/seo-audit.ts'

test('brand rules catch the expired federal tax credit and hype words', () => {
  assert.deepEqual(findBrandRuleHits('Plain, honest roofing in Austin.'), [])
  assert.ok(findBrandRuleHits('Claim the 30% federal tax credit').some((h) => h.rule === 'tax-credit'))
  assert.ok(findBrandRuleHits('The ITC makes solar cheaper').some((h) => h.rule === 'tax-credit'))
  assert.ok(findBrandRuleHits('A revolutionary roof').some((h) => h.rule === 'hype-word'))
})

test('removing a tax credit mention is allowed, adding one is not', () => {
  assert.equal(addsTaxCreditMention('Get the federal solar tax credit.', 'Get the Austin Energy rebate.'), false)
  assert.equal(addsTaxCreditMention('Get the Austin Energy rebate.', 'Plus the federal tax credit.'), true)
  assert.equal(addsTaxCreditMention('', 'const roofPitch = 6'), false)
})

test('path guard blocks secrets, CI, deps, auth, db and the agent itself', () => {
  for (const blocked of [
    '.env.local',
    '.github/workflows/ci.yml',
    'package.json',
    'pnpm-lock.yaml',
    'src/auth.js',
    'src/proxy.js',
    'src/lib/db/pool.js',
    'site-agent/agent/instructions.md',
    'migrations/0001.sql',
    'public/hero.png',
    '../outside.js',
  ]) {
    assert.notEqual(checkPath(blocked), null, `${blocked} should be blocked`)
  }
  for (const allowed of ['src/components/hero.jsx', 'src/app/robots.txt', './src/lib/root-metadata.js', 'docs/notes.md']) {
    assert.equal(checkPath(allowed), null, `${allowed} should be allowed`)
  }
})

test('branch names are namespaced and safe', () => {
  assert.equal(branchName('Service Page Meta!', new Date('2026-12-07T12:00:00Z')), 'site-agent/2026-12-07-service-page-meta')
})

test('SEO audit reads the head, body, and JSON-LD', () => {
  const html = `<!doctype html><html lang="en"><head>
    <title>Roof Replacement in Austin, TX | Texas Solar and Roofing</title>
    <meta name="description" content="Free roof inspections and honest replacement estimates across Central Texas. Numbers vary by roof and carrier. No pressure.">
    <link rel="canonical" href="https://www.texassolarandroofingpros.com/roofing">
    <meta property="og:title" content="Roofing"><meta property="og:description" content="Roofing in Austin">
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"RoofingContractor","name":"TSRP"},{"@type":"FAQPage"}]}</script>
  </head><body><h1>Roof replacement in Austin</h1><h2>What does it cost?</h2>
    <img src="a.jpg" alt="Crew on a roof"><img src="b.jpg">
    <a href="/solar">Solar</a><a href="https://www.texassolarandroofingpros.com/guides">Guides</a><a href="https://example.com" rel="nofollow">x</a>
  </body></html>`
  const report = auditHtml('https://www.texassolarandroofingpros.com/roofing', html)
  assert.equal(report.h1.length, 1)
  assert.deepEqual(report.jsonLdTypes.sort(), ['FAQPage', 'RoofingContractor'])
  assert.deepEqual(report.images, { total: 2, missingAlt: 1 })
  assert.equal(report.links.internal, 2)
  assert.equal(report.links.external, 1)
  const checks = report.issues.map((i) => i.check)
  assert.ok(checks.includes('open-graph'), 'missing og:image is flagged')
  assert.ok(checks.includes('images'))
  assert.ok(!checks.includes('h1'))
  assert.ok(!checks.includes('structured-data'))
})

test('SEO audit flags a page with no title, meta, or H1', () => {
  const report = auditHtml('https://www.texassolarandroofingpros.com/x', '<html><head></head><body><p>hi</p></body></html>')
  const high = report.issues.filter((i) => i.severity === 'high').map((i) => i.check)
  assert.deepEqual(high.sort(), ['h1', 'meta-description', 'title'])
})

test('Almanac filter keeps only open tasks about this business', async () => {
  const sample = {
    tasks: [
      { id: '1', title: 'Texas Solar: fix the social feed', status: 'open' },
      { id: '2', title: 'Texas Solar: old thing', status: 'done' },
      { id: '3', title: 'Boundaryless planning', status: 'open' },
      { id: '4', title: 'Kathy: financing link for the site', status: 'open', notes: 'x'.repeat(900) },
    ],
  }
  const tasks = filterSiteTasks(sample)
  assert.deepEqual(tasks.map((t) => t.id), ['1', '4'])
  assert.equal(tasks[1].notes?.length, 600)

  const real = process.env.ALMANAC_TASKS_FILE
  if (real) {
    const fromFile = filterSiteTasks(JSON.parse(await readFile(real, 'utf8')))
    console.log(`Real Almanac export: ${fromFile.length} open site task(s): ${fromFile.map((t) => t.title).join(' | ')}`)
  }
})
