import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { sendReportEmail } from '../lib/email.ts'
import { ensureLabel, gh, repoPath } from '../lib/github.ts'
import { draftsSection } from '../lib/report.ts'
import { getSite, SITE_IDS, type Site } from '../lib/sites.ts'

type Filed = { site: string; url?: string; number?: number; closedPrevious: number[]; error?: string }

async function fileSiteIssue(site: Site, title: string, body: string): Promise<Filed> {
  const closedPrevious: number[] = []
  try {
    await ensureLabel(site, config.github.reportLabel, '5319e7', 'Run report from the site agent').catch(() => {})
    const previous = await gh<Array<{ number: number }>>(
      site,
      repoPath(site, `/issues?state=open&labels=${config.github.reportLabel}&per_page=10`),
    ).catch(() => [])
    const issue = await gh<{ number: number; html_url: string }>(site, repoPath(site, '/issues'), {
      method: 'POST',
      body: {
        title,
        body: `${body}\n\n---\n_Filed by the site agent (eve on Vercel)._`,
        labels: [config.github.reportLabel],
        assignees: [config.github.reviewer],
      },
    })
    for (const old of previous) {
      try {
        await gh(site, repoPath(site, `/issues/${old.number}/comments`), { method: 'POST', body: { body: `Superseded by #${issue.number}.` } })
        await gh(site, repoPath(site, `/issues/${old.number}`), { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } })
        closedPrevious.push(old.number)
      } catch {
        // best effort
      }
    }
    return { site: site.id, url: issue.html_url, number: issue.number, closedPrevious }
  } catch (error) {
    return { site: site.id, closedPrevious, error: (error as Error).message }
  }
}

export default defineTool({
  description: [
    "File this run's report. Each site's section becomes an issue in that site's own repo, so a private site's findings stay in its private repo.",
    'Then everything is emailed to Dallas as one combined report: the summary first, then the Sanity drafts waiting for review, then each site.',
    'List every draft that propose_sanity_draft saved this run in `sanityDrafts`. The email says they are unpublished drafts and links each one to Studio.',
    'Call it once, at the end of a scheduled run. It closes the previous open report in each repo.',
    "Public repos (tsrp, tandra) make their section public: no customer details, lead counts, revenue, or another site's private findings there.",
  ].join(' '),
  inputSchema: z.object({
    title: z
      .string()
      .min(8)
      .max(100)
      .describe('Email subject only, never put on a public issue. e.g. "Site report, Dec 7: 4 sites, 3 PRs, 2 SEO drafts"'),
    summary: z
      .string()
      .min(40)
      .describe('Markdown for the top of the email only: one line per site with its state and the most important thing to do.'),
    sites: z
      .array(
        z.object({
          site: z.enum(SITE_IDS),
          body: z.string().min(100).describe("Markdown report for this site, following the report format in the instructions."),
        }),
      )
      .min(1),
    sanityDrafts: z
      .array(
        z.object({
          site: z.enum(SITE_IDS),
          document: z.string().min(1).describe('The page or document title.'),
          studioUrl: z.string().url().optional().describe('studioUrl from propose_sanity_draft, when it returned one.'),
          change: z.string().min(10).describe('One line: what the draft changes and why.'),
        }),
      )
      .default([])
      .describe('Every Sanity draft saved this run. Email only: drafts are unpublished, so keep their text off public issues.'),
  }),
  label: { start: () => 'File the run report' },
  endsTurn: true,
  async execute({ title, summary, sites, sanityDrafts }) {
    const reportDate = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })
    // File every issue, but never let a GitHub failure lose the report: the email goes out either way.
    const filed = await Promise.all(
      sites.map(({ site, body }) => {
        const s = getSite(site)
        // The combined title can mention other sites, so each repo's issue gets a neutral title of its own.
        return fileSiteIssue(s, `${s.name}: site report, ${reportDate}`, body)
      }),
    )
    const sections = sites.map(({ site, body }) => {
      const s = getSite(site)
      const result = filed.find((f) => f.site === site)
      const link = result?.url ? `[Open on GitHub](${result.url})` : `_The GitHub issue couldn't be filed: ${result?.error ?? 'unknown error'}_`
      return `# ${s.name}\n\n${link}\n\n${body}`
    })
    const email = await sendReportEmail(title, [summary, draftsSection(sanityDrafts), ...sections].join('\n\n---\n\n')).catch((error: Error) => ({
      sent: false,
      reason: error.message,
    }))
    return { filed, email }
  },
})
