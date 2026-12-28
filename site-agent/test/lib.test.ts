import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

import { filterSiteTasks } from '../agent/lib/almanac.ts'
import { senderOf } from '../agent/lib/email.ts'
import { addsTaxCreditMention, findBrandRuleHits } from '../agent/lib/brand-rules.ts'
import { branchName, checkPath } from '../agent/lib/path-guard.ts'
import { auditHtml } from '../agent/lib/seo-audit.ts'
import { addedBannedPatterns, getSite, sameSite, SITES } from '../agent/lib/sites.ts'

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

test('data profile hides personal values and keeps aggregates', async () => {
  const { profileRows, nearDuplicateNames } = await import('../agent/lib/data-profile.ts')
  const rows = [
    { 'Client Name': 'Ann Lee', Email: 'ann@x.com', Status: 'Sent', 'Quote Number': 'Q-1', 'Created At': '2026-10-02', Total: 18000 },
    { 'Client Name': 'Ann Lee', Email: 'ANN@x.com ', Status: 'Sent', 'Quote Number': 'Q-1', 'Created At': '2026-10-09', Total: 21000 },
    { 'Client Name': 'Bo Diaz', Email: '', Status: 'Sent', 'Quote Number': 'Q-2', 'Created At': '2026-11-01', Total: 9000 },
    { 'Client Name': 'Cy Ray', Email: 'cy@x.com', Status: 'Paid', 'Quote Number': 'Q-3', 'Created At': '2026-11-03', Total: 12000 },
  ]
  const profile = profileRows(rows)
  const json = JSON.stringify(profile)
  for (const secret of ['Ann', 'ann@x.com', 'Bo Diaz', '18000']) assert.ok(!json.includes(secret), `${secret} leaked`)
  const col = (name: string) => profile.columns.find((c) => c.column === name)!
  assert.equal(col('Email').kind, 'personal (values hidden)')
  assert.equal(col('Email').filledPct, 75)
  assert.equal(col('Quote Number').duplicateValues, 1)
  assert.deepEqual(col('Created At').byMonth, { '2026-10': 2, '2026-11': 2 })
  assert.deepEqual(col('Status').values, { Sent: 3, '(other, fewer than 3 each)': 1 })
  assert.equal(profile.duplicatePeople.byEmail, 1)
  assert.equal(nearDuplicateNames(['Ann Lee', 'ann  lee', 'Bo Diaz']), 1)
})

test('sites have unique ids, repos and URLs, and resolve by id', () => {
  assert.equal(new Set(SITES.map((s) => s.id)).size, SITES.length)
  assert.equal(new Set(SITES.map((s) => s.repo)).size, SITES.length)
  assert.equal(getSite('tandra').url, 'https://www.tandra.me')
  assert.throws(() => getSite('nope'))
  assert.ok(sameSite(getSite('justice'), new URL('https://justice-peters.com/about')))
  assert.ok(!sameSite(getSite('justice'), new URL('https://www.tandra.me/')))
})

test("each site's banned text is refused only when a change adds it", () => {
  const tandra = getSite('tandra')
  assert.deepEqual(addedBannedPatterns(tandra, '', 'Welcome to Birdcreek'), [])
  assert.equal(addedBannedPatterns(tandra, '', 'Welcome to BirdCreek').length, 1)
  assert.equal(addedBannedPatterns(tandra, "import { X } from 'lucide-react'", "import { Y } from 'lucide-react'").length, 0)
  assert.equal(addedBannedPatterns(tandra, '', "import { Y } from 'lucide-react'").length, 1)
  assert.deepEqual(addedBannedPatterns(getSite('tsrp'), '', 'BirdCreek'), [])
})

test('portfolio blocks database paths on top of the shared list', () => {
  const portfolio = getSite('portfolio')
  assert.notEqual(checkPath('api/db/client.ts', portfolio.extraBlockedPaths), null)
  assert.notEqual(checkPath('supabase/migrations/001.sql'), null)
  assert.equal(checkPath('src/components/Gallery.tsx', portfolio.extraBlockedPaths), null)
})

test('the report sender is never wrapped twice (Resend refuses "A <B <c@d>>")', () => {
  assert.equal(senderOf('info@example.com', 'Site Agent'), 'Site Agent <info@example.com>')
  assert.equal(senderOf('Texas Solar <info@example.com>', 'Site Agent'), 'Texas Solar <info@example.com>')
  assert.equal(senderOf(' info@example.com ', 'Site Agent'), 'Site Agent <info@example.com>')
})

test('sanity draft paths: fields, indexes and _key selectors parse; slug and bad paths are refused', async () => {
  const { parsePath } = await import('../agent/lib/sanity-paths.ts')
  assert.deepEqual(parsePath('seo.title'), [
    { kind: 'field', name: 'seo' },
    { kind: 'field', name: 'title' },
  ])
  assert.deepEqual(parsePath('sections[_key=="a1b2"].heading'), [
    { kind: 'field', name: 'sections' },
    { kind: 'key', key: 'a1b2' },
    { kind: 'field', name: 'heading' },
  ])
  assert.deepEqual((parsePath('faqs[2].answer') as unknown[])[1], { kind: 'index', index: 2 })
  assert.ok('error' in parsePath('slug.current'))
  assert.ok('error' in parsePath('_type'))
  assert.ok('error' in parsePath('sections[*].heading'))
})

test('sanity draft paths only land on fields whose parent exists', async () => {
  const { parsePath, resolvePath } = await import('../agent/lib/sanity-paths.ts')
  const doc = { seo: { title: 'Old' }, sections: [{ _key: 'a1', heading: 'Hi' }] }
  const at = (path: string) => resolvePath(doc, parsePath(path) as never)
  assert.deepEqual(at('seo.title'), { parentExists: true, value: 'Old' })
  assert.deepEqual(at('seo.description'), { parentExists: true, value: undefined })
  assert.deepEqual(at('sections[_key=="a1"].heading'), { parentExists: true, value: 'Hi' })
  assert.equal(at('sections[_key=="zz"].heading').parentExists, false)
  assert.equal(at('missing.title').parentExists, false)
  assert.equal(at('sections[5]').parentExists, false)
})

test('sanity drafts get array keys, SEO length limits, and readable text for the brand checks', async () => {
  const { seoLengthProblem, textOf, withArrayKeys } = await import('../agent/lib/sanity-paths.ts')
  let n = 0
  const keyed = withArrayKeys([{ _type: 'block', children: [{ _type: 'span', text: 'Hi' }] }], () => `k${n++}`) as Array<Record<string, unknown>>
  assert.ok(keyed[0]?._key)
  assert.ok((keyed[0]?.children as Array<Record<string, unknown>>)[0]?._key)
  assert.ok(seoLengthProblem('seo.title', 'Too short'))
  assert.equal(seoLengthProblem('seo.title', 'Roof Repair in Austin, TX | Free Estimates'), undefined)
  assert.equal(seoLengthProblem('heading', 'x'), undefined)
  assert.equal(textOf([{ _type: 'block', children: [{ _type: 'span', text: 'Claim the federal tax credit' }] }]).trim(), 'Claim the federal tax credit')
})

test('the report email says Sanity drafts are unpublished and links each one', async () => {
  const { draftsSection } = await import('../agent/lib/report.ts')
  const text = draftsSection([{ site: 'tsrp', document: 'Heat pumps', studioUrl: 'https://studio.example/x', change: 'Removes the tax credit paragraph.' }])
  assert.match(text, /Nothing is live yet/u)
  assert.match(text, /\[Heat pumps\]\(https:\/\/studio\.example\/x\)/u)
  assert.match(text, /Texas Solar and Roofing Pros/u)
  assert.match(draftsSection([]), /No Sanity drafts this run/u)
})
