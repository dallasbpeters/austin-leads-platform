# Site agent

An [eve](https://vercel.com/docs/frameworks/agents/eve) agent, deployed on Vercel, that reviews four sites twice a week and proposes improvements for a person to approve. It never changes a live site.

| id | Site | Repo | CMS |
| --- | --- | --- | --- |
| `tsrp` | www.texassolarandroofingpros.com | dallasbpeters/austin-leads-platform (public) | Sanity `xuhfhjna` |
| `tandra` | www.tandra.me | dallasbpeters/tandra-peters-consulting (public) | Sanity `7irm699i` |
| `justice` | www.justice-peters.com | dallasbpeters/justice-website (private) | Sanity `7gfy8f7f` |
| `portfolio` | dallaspeters.com (site key `dallas-images`) | dallasbpeters/photo-portfolio (private) | none |

Each site's URL, repo, rules, banned text, protected paths and PR limits live in `agent/lib/sites.ts`. To add a site, add an entry there and give the GitHub token access to its repo.

## What it does

**Mondays and Thursdays at 2:00 AM Central** (`agent/schedules/site-improvement.ts`):

1. Reads Dallas's open Almanac Desk tasks about the business, the last report, and the agent's own past PRs (merged, open, and rejected).
2. Runs PageSpeed Insights (mobile) and an on-page SEO/AEO audit on the homepage and the 3 key service pages, and compares with the last run.
3. Audits about 10 more pages from the sitemap, rotating so the whole site is covered over about two weeks.
4. Reads each page's real content and SEO fields from Sanity through Sanity Context.
5. Reviews what it found with its skills: `seo-aeo-best-practices`; UX with `ux-review`, `ux-heuristic-review`, `design-critique`, `interface-polish` and `dallas-design-rules`; accessibility with `accessibility-review` and `wcag-accessibility-audit`; words with `brand-voice`, `copywriting` and `ux-copy`; Sanity with `content-modeling-best-practices` and `sanity-best-practices`; on Mondays `workflow-streamlining`; and on the first run of the month `service-recommendations`.
6. Proposes changes, capped per run:
   - at most **2 draft pull requests** on TSRP and **1** on each other site (labeled `site-agent`, assigned to Dallas), and none on a site while its limit is already waiting for review (3 on TSRP, 2 elsewhere),
   - at most **4 unpublished Sanity drafts** of meta titles and descriptions (publish them in Studio to go live).
7. Files a **report issue** (labeled `site-agent-report`) in **each site's own repo**, so a private site's findings stay private, and **emails one combined report** to `REPORT_EMAIL_TO` through Resend. The email goes out even if GitHub refuses an issue. GitHub doesn't notify you about issues filed with your own token, so the email is the notification. Each new report closes that repo's previous one.

On Mondays it also profiles **Zoho** (quotes and Christmas invoices sheets, WorkDrive customer folders, CRM contacts, leads and deals) for workflow problems: skipped steps, double entry, duplicate customers, stuck statuses. These tools are read-only and return counts and percentages, never names, contacts, or amounts. On the first run of each month it suggests up to 3 outside services, each tied to evidence.

To change the cadence, edit the `cron` in `agent/schedules/site-improvement.ts` and redeploy.

## Guardrails

These are enforced in code, not just asked of the model:

| Guardrail | Where |
| --- | --- |
| Code changes only as **draft PRs** on `site-agent/*` branches; never pushes to `main` | `tools/open_pull_request.ts` |
| Refuses protected paths: env files, secrets, `.github/`, auth, `src/lib/db/`, migrations, `package.json` and lockfiles, `next.config.mjs`, binary assets, and `site-agent/` itself | `lib/path-guard.ts` |
| Stops opening PRs while 3 of its PRs wait for review (`SITE_AGENT_MAX_OPEN_PRS`) | `tools/open_pull_request.ts` |
| Refuses any TSRP change that **adds** a federal solar tax credit mention, and any change that adds a site's banned text ("BirdCreek" or lucide icons on Tandra's site) | `lib/brand-rules.ts`, `lib/sites.ts` |
| Zoho access is read-only in code, and results are aggregates with personal columns hidden | `lib/zoho.ts`, `lib/data-profile.ts` |
| Sanity writes only to `drafts.*` (never published), on existing fields only, never `slug`, images or references, with SEO length and brand-rule checks | `tools/propose_sanity_draft.ts` |
| Spend cap: a run stops at $10 of model cost, 4M new input tokens or 250k output tokens (about $90 a month at most) | `agent.ts` |
| HTTP API rejects anonymous callers in production (eve's default `vercelOidc` policy) | eve default channel |

The TSRP and Tandra repos are public, so the agent's PRs and report issues there are public. Its instructions forbid customer details, lead volumes, revenue, private task notes, and one site's findings in another site's report.

## Layout

```text
site-agent/
├── agent/
│   ├── agent.ts              model (Claude Sonnet 5.5 via AI Gateway), spend limits
│   ├── instructions.md       the job, facts, procedure, report format
│   ├── connections/sanity.ts Sanity Context MCP (read-only content + schema)
│   ├── tools/                site audits, PageSpeed, Zoho profiling, repo read, PRs, Sanity drafts, report
│   ├── skills/               SEO/AEO, UX, design, accessibility, copy, Sanity, workflow, services, brand voice
│   ├── schedules/            Monday and Thursday run
│   ├── hooks/                ends scheduled sessions when their turn settles
│   └── lib/                  config, GitHub client, SEO parser, guardrails
├── scripts/sync-almanac-tasks.mjs
└── test/lib.test.ts          node:test unit tests for the guardrails and parsers
```

## Setup

1. **Create the Vercel project.** From this folder: `npx eve link` (create a new project, for example `tsrp-site-agent`), or import the repo in Vercel with **Root Directory** set to `site-agent`. It is separate from the site's own project, so a bad agent deploy can't affect the site.
2. **Add environment variables** to that project from `.env.example`:
   - `GITHUB_TOKEN`: a fine-grained token owned by `dallasbpeters` for `austin-leads-platform`, `tandra-peters-consulting`, `justice-website` and `photo-portfolio`, with Contents, Pull requests, and Issues set to read/write.
   - `SANITY_TANDRA_READ_TOKEN`, `SANITY_JUSTICE_READ_TOKEN`: optional Viewer tokens, only needed if those datasets are private.
   - `SANITY_CONTEXT_MCP_URL` and `SANITY_CONTEXT_ORG_TOKEN`: the same values the site uses for `POST /api/chat`.
   - `SANITY_API_WRITE_TOKEN`: an Editor token for TSRP, used only to save unpublished drafts.
   - `SANITY_TANDRA_WRITE_TOKEN`, `SANITY_JUSTICE_WRITE_TOKEN`: Editor tokens for those datasets, used only to save unpublished drafts. Without one, that site's copy fixes go in the report instead.
   - `SANITY_TANDRA_STUDIO_URL`, `SANITY_JUSTICE_STUDIO_URL`: optional; the Studio URLs, so the report email links each draft.
   - `PAGESPEED_API_KEY`: optional; the same key the site's PageSpeed tool uses.
   - `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (or `REPORT_EMAIL_FROM`), and `REPORT_EMAIL_TO`: report emails.
   - `ZOHO_*` and `CHRISTMAS_SHEET_*`: the same values the site uses. The refresh token needs read scopes for Sheet, WorkDrive, and (for the CRM tool) `ZohoCRM.modules.READ`.
   - `ANTHROPIC_API_KEY`: optional. When set, the agent calls Anthropic directly and bills that account. Without it, it uses AI Gateway (OIDC auth), which needs AI Gateway credits on the team.
3. **Deploy:** `npx eve deploy`. Vercel creates the schedule `eve.site-improvement`.
4. **Almanac tasks (optional):** connect a Vercel Blob store to the agent project, then on the Mac:

   ```bash
   cd site-agent
   ALMANAC_TASKS_FILE=<path to Almanac Desk tasks.json> node scripts/sync-almanac-tasks.mjs --dry-run   # check what leaves the machine
   ALMANAC_TASKS_FILE=<path> BLOB_READ_WRITE_TOKEN=<token> npm run almanac:sync
   ```

   Set the printed `ALMANAC_TASKS_URL` on the project. Only open tasks that mention the business (Texas Solar, TSRP, Kathy, Christmas lights) are published, with notes cut to 600 characters. Re-run it whenever you want the agent to see new tasks; a launchd job can run it daily.

## Run it now

```bash
vercel schedules invoke eve.site-improvement    # production, as the schedule would
npx eve dev                                       # local terminal UI; ask it anything
curl -X POST http://localhost:2000/eve/v1/dev/schedules/site-improvement   # local run of the schedule
```

Run history: `vercel schedules executions list eve.site-improvement`. Each run's trace, tool calls, and token use are under **Agent Runs** in the Vercel dashboard.

## Develop

```bash
npm install
npm test            # guardrail and parser unit tests
npm run typecheck
npx eve info        # discovered tools, skills, schedules
```

The root site's lint, typecheck, and Vitest ignore `site-agent/`; CI runs this package's tests in its own job.
