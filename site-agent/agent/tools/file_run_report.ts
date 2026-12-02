import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { sendReportEmail } from '../lib/email.ts'
import { ensureLabel, gh, repoPath } from '../lib/github.ts'

export default defineTool({
  description:
    "File this run's report as a GitHub issue for Dallas and email it to him: scores and trends, the PRs and Sanity drafts made this run, ideas that need a person, workflow streamlining proposals, and suggested Almanac tasks. Call it once, at the end of a scheduled run. It closes the previous open report so only the latest one is open.",
  inputSchema: z.object({
    title: z.string().min(8).max(100).describe('e.g. "Site report, week of Dec 7: 2 PRs, 3 SEO drafts"'),
    body: z.string().min(100).describe('Markdown report following the report format in the instructions.'),
  }),
  label: { start: () => 'File the run report' },
  endsTurn: true,
  async execute({ title, body }) {
    // File the issue, but never let a GitHub failure lose the report: the email goes out either way.
    let issue: { number: number; html_url: string } | undefined
    let issueError: string | undefined
    const closedPrevious: number[] = []
    try {
      await ensureLabel(config.github.reportLabel, '5319e7', 'Run report from the site agent').catch(() => {})
      const previous = await gh<Array<{ number: number }>>(
        repoPath(`/issues?state=open&labels=${config.github.reportLabel}&per_page=10`),
      ).catch(() => [])
      issue = await gh<{ number: number; html_url: string }>(repoPath('/issues'), {
        method: 'POST',
        body: {
          title,
          body: `${body}\n\n---\n_Filed by the TSRP site agent (eve on Vercel)._`,
          labels: [config.github.reportLabel],
          assignees: [config.github.reviewer],
        },
      })
      for (const old of previous) {
        try {
          await gh(repoPath(`/issues/${old.number}/comments`), { method: 'POST', body: { body: `Superseded by #${issue.number}.` } })
          await gh(repoPath(`/issues/${old.number}`), { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } })
          closedPrevious.push(old.number)
        } catch {
          // best effort
        }
      }
    } catch (error) {
      issueError = (error as Error).message
    }
    // GitHub doesn't notify you about issues filed with your own token, so email the report too.
    const emailBody = issueError
      ? `> The GitHub issue couldn't be filed (${issueError}). Check the agent's GITHUB_TOKEN has Issues read/write.\n\n${body}`
      : body
    const email = await sendReportEmail(title, emailBody, issue?.html_url).catch((error: Error) => ({ sent: false, reason: error.message }))
    return { filed: Boolean(issue), url: issue?.html_url, number: issue?.number, issueError, closedPrevious, email }
  },
})
