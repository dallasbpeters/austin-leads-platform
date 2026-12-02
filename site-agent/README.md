# TSRP site agent

An [eve](https://vercel.com/docs/frameworks/agents/eve) agent, deployed on Vercel, that reviews the Texas Solar and Roofing Pros site every week and proposes improvements for a person to approve. It never changes the live site.

## What it does

**Every Monday at 6:00 AM Central** (`agent/schedules/weekly-improvement.ts`):

1. Reads Dallas's open Almanac Desk tasks about the business and the agent's own past PRs (merged, open, and rejected).
2. Runs PageSpeed Insights (mobile) on the key pages and an on-page SEO/AEO audit on up to about 15 pages from the sitemap.
3. Reads each page's real content and SEO fields from Sanity through Sanity Context.
4. Reviews what it found with its skills: `seo-aeo-best-practices`, `ux-review`, `accessibility-review`, `workflow-streamlining`, and `brand-voice`.
5. Proposes changes, capped per run:
   - up to **2 draft pull requests** (labeled `site-agent`, assigned to Dallas),
   - up to **6 unpublished Sanity drafts** of meta titles and descriptions (publish them in Studio to go live).
6. Files a **report issue** (labeled `site-agent-report`) with scores, what it did, what needs a person, workflow streamlining ideas, and suggested Almanac tasks. The previous report is closed.

**Every Thursday at 6:00 AM Central** (`agent/schedules/midweek-health-check.ts`): a cheap regression check. It files a report only if something broke.

## Guardrails

These are enforced in code, not just asked of the model:

| Guardrail | Where |
| --- | --- |
| Code changes only as **draft PRs** on `site-agent/*` branches; never pushes to `main` | `tools/open_pull_request.ts` |
| Refuses protected paths: env files, secrets, `.github/`, auth, `src/lib/db/`, migrations, `package.json` and lockfiles, `next.config.mjs`, binary assets, and `site-agent/` itself | `lib/path-guard.ts` |
| Stops opening PRs while 3 of its PRs wait for review (`SITE_AGENT_MAX_OPEN_PRS`) | `tools/open_pull_request.ts` |
| Refuses any change that **adds** a federal solar tax credit mention | `lib/brand-rules.ts` |
| Sanity writes only to `drafts.*`, and only `seo.title` / `seo.description`, with length and brand-rule checks | `tools/propose_sanity_seo_draft.ts` |
| Spend cap: a run stops at $8 of model cost or 3M new input tokens | `agent.ts` |
| HTTP API rejects anonymous callers in production (eve's default `vercelOidc` policy) | eve default channel |

The repo is public, so the agent's PRs and reports are public. Its instructions forbid customer details, lead volumes, revenue, and private task notes in either.

## Layout

```text
site-agent/
├── agent/
│   ├── agent.ts              model (Claude Sonnet 5.5 via AI Gateway), spend limits
│   ├── instructions.md       the job, facts, weekly procedure, report format
│   ├── connections/sanity.ts Sanity Context MCP (read-only content + schema)
│   ├── tools/                site audits, PageSpeed, repo read, PRs, Sanity drafts, report
│   ├── skills/               SEO/AEO, UX, accessibility, workflow, brand voice
│   ├── schedules/            weekly run, midweek health check
│   ├── hooks/                ends scheduled sessions when their turn settles
│   └── lib/                  config, GitHub client, SEO parser, guardrails
├── scripts/sync-almanac-tasks.mjs
└── test/lib.test.ts          node:test unit tests for the guardrails and parsers
```

## Setup

1. **Create the Vercel project.** From this folder: `npx eve link` (create a new project, for example `tsrp-site-agent`), or import the repo in Vercel with **Root Directory** set to `site-agent`. It is separate from the site's own project, so a bad agent deploy can't affect the site.
2. **Add environment variables** to that project from `.env.example`:
   - `GITHUB_TOKEN`: a fine-grained token for `dallasbpeters/austin-leads-platform` only, with Contents, Pull requests, and Issues set to read/write.
   - `SANITY_CONTEXT_MCP_URL` and `SANITY_CONTEXT_ORG_TOKEN`: the same values the site uses for `POST /api/chat`.
   - `SANITY_API_WRITE_TOKEN`: an Editor token, used only to save unpublished SEO drafts.
   - `PAGESPEED_API_KEY`: optional; the same key the site's PageSpeed tool uses.
   - No model key: AI Gateway authenticates with the project's OIDC token. Usage bills to the Vercel team.
3. **Deploy:** `npx eve deploy`. Vercel creates the two schedules (`eve.weekly-improvement`, `eve.midweek-health-check`).
4. **Almanac tasks (optional):** connect a Vercel Blob store to the agent project, then on the Mac:

   ```bash
   cd site-agent
   ALMANAC_TASKS_FILE=<path to Almanac Desk tasks.json> node scripts/sync-almanac-tasks.mjs --dry-run   # check what leaves the machine
   ALMANAC_TASKS_FILE=<path> BLOB_READ_WRITE_TOKEN=<token> npm run almanac:sync
   ```

   Set the printed `ALMANAC_TASKS_URL` on the project. Only open tasks that mention the business (Texas Solar, TSRP, Kathy, Christmas lights) are published, with notes cut to 600 characters. Re-run it whenever you want the agent to see new tasks; a launchd job can run it daily.

## Run it now

```bash
vercel schedules invoke eve.weekly-improvement    # production, as the schedule would
npx eve dev                                       # local terminal UI; ask it anything
curl -X POST http://localhost:2000/eve/v1/dev/schedules/weekly-improvement   # local run of the schedule
```

Run history: `vercel schedules executions list eve.weekly-improvement`. Each run's trace, tool calls, and token use are under **Agent Runs** in the Vercel dashboard.

## Develop

```bash
npm install
npm test            # guardrail and parser unit tests
npm run typecheck
npx eve info        # discovered tools, skills, schedules
```

The root site's lint, typecheck, and Vitest ignore `site-agent/`; CI runs this package's tests in its own job.
