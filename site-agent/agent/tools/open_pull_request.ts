import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { addsTaxCreditMention } from '../lib/brand-rules.ts'
import { config } from '../lib/config.ts'
import { ensureLabel, gh, listAgentPulls, readRepoFile, repoPath } from '../lib/github.ts'
import { addedBannedPatterns, getSite, SITE_IDS, TAX_CREDIT_SITE } from '../lib/sites.ts'
import { branchName, checkPath, MAX_FILE_BYTES, MAX_FILES_PER_PR, normalizePath } from '../lib/path-guard.ts'

const ATTRIBUTION = '\n\n---\n_Opened by the site agent (eve on Vercel) for human review. Nothing here ships until a person merges it._'

export default defineTool({
  description: [
    "Open a DRAFT pull request against one site's repo with one focused improvement. This is the only way the agent changes code; it never pushes to main.",
    'Each file in `files` is the COMPLETE new content of that file (read it with read_repo_file first and change only what the improvement needs).',
    "Protected paths (env files, auth, database, CI, dependencies, next.config, the agent itself, and each site's own protected paths) are refused, and so is text a site's rules ban.",
    'Keep one concern per PR, and explain in `body` what changed, why, how it was checked, and what a reviewer should look at.',
  ].join(' '),
  inputSchema: z.object({
    site: z.enum(SITE_IDS).describe('Which site: tsrp, tandra, justice, or portfolio.'),
    title: z.string().min(8).max(90).describe('Conventional commit style, e.g. "fix(seo): add meta descriptions to service pages".'),
    slug: z.string().min(3).max(48).describe('Short branch slug, e.g. "service-page-meta".'),
    body: z.string().min(40).describe('Markdown PR description: Why, What changed, How to verify, Risk.'),
    category: z.enum(['seo', 'performance', 'ux', 'accessibility', 'content', 'workflow']),
    almanacTaskId: z.string().optional().describe('The Almanac task this closes, if any.'),
    files: z
      .array(z.object({ path: z.string().min(1), content: z.string() }))
      .min(1)
      .max(MAX_FILES_PER_PR),
  }),
  label: { start: ({ site, title }) => `Open draft PR on ${site}: ${title}` },
  async execute({ site: siteId, title, slug, body, category, almanacTaskId, files }) {
    const site = getSite(siteId)
    const open = (await listAgentPulls(site, 'open')).filter((p) => p.state === 'open')
    if (open.length >= site.maxOpenPrs) {
      return {
        opened: false,
        reason: `${open.length} agent PRs on ${site.name} are still waiting for review (limit ${site.maxOpenPrs}). Put this idea in the run report instead.`,
        waiting: open.map((p) => p.url),
      }
    }

    const problems: string[] = []
    const prepared: Array<{ path: string; content: string; isNew: boolean }> = []
    for (const file of files) {
      const path = normalizePath(file.path)
      const blocked = checkPath(path, site.extraBlockedPaths)
      if (blocked) {
        problems.push(blocked)
        continue
      }
      if (Buffer.byteLength(file.content) > MAX_FILE_BYTES) {
        problems.push(`${path} is over ${MAX_FILE_BYTES / 1000} KB.`)
        continue
      }
      const current = await readRepoFile(site, path)
      if (current && current.content === file.content) {
        problems.push(`${path} is unchanged; drop it from the PR.`)
        continue
      }
      const banned = addedBannedPatterns(site, current?.content ?? '', file.content)
      if (banned.length > 0) {
        problems.push(`${path} breaks ${site.name}'s rules: ${banned.join(' ')}`)
        continue
      }
      if (site.id === TAX_CREDIT_SITE && addsTaxCreditMention(current?.content ?? '', file.content)) {
        problems.push(`${path} adds a federal solar tax credit mention. That credit expired December 31, 2025 and must not appear.`)
        continue
      }
      prepared.push({ path, content: file.content, isNew: !current })
    }
    if (problems.length > 0) return { opened: false, problems }

    const base = site.baseBranch
    const baseRef = await gh<{ object: { sha: string } }>(site, repoPath(site, `/git/ref/heads/${base}`))
    const baseCommit = await gh<{ tree: { sha: string } }>(site, repoPath(site, `/git/commits/${baseRef.object.sha}`))
    const tree = await gh<{ sha: string }>(site, repoPath(site, '/git/trees'), {
      method: 'POST',
      body: {
        base_tree: baseCommit.tree.sha,
        tree: prepared.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.content })),
      },
    })
    const commit = await gh<{ sha: string }>(site, repoPath(site, '/git/commits'), {
      method: 'POST',
      body: { message: `${title}\n\nOpened by the site agent for review.`, tree: tree.sha, parents: [baseRef.object.sha] },
    })

    let branch = branchName(slug)
    try {
      await gh(site, repoPath(site, '/git/refs'), { method: 'POST', body: { ref: `refs/heads/${branch}`, sha: commit.sha } })
    } catch (error) {
      if ((error as { status?: number }).status !== 422) throw error
      branch = `${branch}-${commit.sha.slice(0, 6)}`
      await gh(site, repoPath(site, '/git/refs'), { method: 'POST', body: { ref: `refs/heads/${branch}`, sha: commit.sha } })
    }

    const taskLine = almanacTaskId ? `\n\nAlmanac task: \`${almanacTaskId}\`` : ''
    const pr = await gh<{ number: number; html_url: string }>(site, repoPath(site, '/pulls'), {
      method: 'POST',
      body: { title, head: branch, base, body: `${body}${taskLine}${ATTRIBUTION}`, draft: true },
    })

    // Best effort: labels, assignee, reviewer.
    try {
      await ensureLabel(site, config.github.prLabel, '0e8a16', 'Opened by the site agent')
      await ensureLabel(site, `site-agent:${category}`, 'c5def5', `Site agent ${category} change`)
      await gh(site, repoPath(site, `/issues/${pr.number}/labels`), { method: 'POST', body: { labels: [config.github.prLabel, `site-agent:${category}`] } })
      await gh(site, repoPath(site, `/issues/${pr.number}/assignees`), { method: 'POST', body: { assignees: [config.github.reviewer] } })
    } catch {
      // labels and assignees are nice to have
    }

    return {
      opened: true,
      site: site.id,
      url: pr.html_url,
      number: pr.number,
      branch,
      files: prepared.map((f) => `${f.isNew ? 'A' : 'M'} ${f.path}`),
    }
  },
})
