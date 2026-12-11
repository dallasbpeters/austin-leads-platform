/** Pieces of the run report that don't need network access. Tests load this file directly. */
import { getSite } from './sites.ts'

export type Draft = { site: string; document: string; studioUrl?: string; change: string }

/** The email's drafts block. Drafts are unpublished, so they live in the private email, not on public issues. */
export function draftsSection(drafts: Draft[]): string {
  if (drafts.length === 0) {
    return '## Sanity drafts\n\nNo Sanity drafts this run.'
  }
  const lines = drafts.map((d) => {
    const name = d.studioUrl ? `[${d.document}](${d.studioUrl})` : `${d.document} (open it in Studio)`
    return `- **${getSite(d.site).name}:** ${name}. ${d.change}`
  })
  return [
    `## Sanity drafts waiting for you (${drafts.length})`,
    '',
    '**These are drafts. Nothing is live yet.** Open each one in Studio, check it, and click **Publish** to put it on the site. To reject one, click **Discard changes**.',
    '',
    ...lines,
  ].join('\n')
}
