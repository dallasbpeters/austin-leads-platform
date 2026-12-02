---
description: Use when looking for ways to save the business time — lead handling, estimates and quotes, Christmas lights jobs and invoices, documents and signing, content publishing, and social posting — or when an Almanac task is about an operational chore.
---

# Workflow streamlining

Texas Solar and Roofing Pros is a small crew. Every hour Kathy spends retyping a lead, chasing a signature, or reformatting a post is an hour not spent on a roof. Look for repeated manual steps the site's admin can remove, and propose them in plain terms.

## The workflows and where they live

Read the code before proposing anything. Paths are repo-relative.

| Workflow | Where | Integrations |
| --- | --- | --- |
| Website lead → notification → CRM | `src/app/api/leads/route.js`, `src/lib/leads/` (db, email, settings, source types), `src/components/lead-capture-form.jsx`, `src/hooks/useLeadForm.js`, admin `src/app/(app)/(admin)/crm`, `src/components/admin/crm-client.jsx`, `lead-settings-client.jsx` | Postgres, Resend email |
| Work requests and scheduling | `src/components/jobber-work-request-embed.jsx`, `src/components/jobber-dialog/`, `src/app/api/jobber/` (OAuth, webhooks), `src/lib/jobber/` (sync) | Jobber |
| Solar quotes | `src/app/api/quotes/`, `src/lib/quotes/`, admin `quotes`, `docs/quotes-setup.md` | Zoho contacts, Resend (open tracking), PDF |
| Christmas lights: slots, jobs, mockups, invoices | admin `christmas`, `src/lib/christmas/`, `docs/christmas-invoices.md` | Zoho Sheet and WorkDrive, Resend, Stripe |
| Documents and e-signing | admin `documents`, `src/app/api/documents/`, `src/app/api/docuseal/`, `src/lib/documents/` | DocuSeal |
| Content publishing | admin `publish`, `src/lib/platform/publish-generate.js`, `docs/sanity-agent-publishing-workflow.md`, Sanity Studio | Sanity, Vercel deploy hook |
| Social and video | admin `social`, `videos`, `src/lib/social/`, `src/lib/reels/`, `docs/video-pipeline.md` | Instagram, TikTok, YouTube, reel renderer |
| Reviews | `docs/google-reviews-sync.md`, `src/app/api/google-reviews/` | Google Business Profile |
| Field software decision | `docs/field-software-options.md`, `docs/jobber-vs-quoteiq.md` | — |

## Look at the real data, in Zoho

The code shows how a workflow is meant to work; Zoho shows how it actually goes. Before proposing a change, run:

- `inspect_zoho_sheets`: the solar quotes and Christmas invoices workbooks. Look for columns nobody fills in (a step people skip), duplicate quote or invoice numbers (double entry), the same customer twice, status values that pile up and never move (a step with no owner), and the monthly rhythm (when the crunch hits).
- `inspect_zoho_workdrive`: the customer folders. Near-duplicate folder names mean a customer got filed twice; empty folders and loose files mean the filing step is manual and gets skipped.
- `inspect_zoho_crm`: Contacts, Leads, Deals. Missing lead sources mean you can't tell which marketing works; leads stuck in "Not contacted" mean speed-to-lead is slipping; duplicate people mean the site, Jobber, and CRM aren't sharing one record.

These tools return counts and percentages only. Report them the same way. If a tool says it lacks access (for example the Zoho token has no CRM scope), report that as a finding: the business can't see that data from the site either.

## What to look for

- **Double entry:** the same customer details typed into two systems (site lead → Jobber client → Zoho contact → quote). Propose one hand-off.
- **Dead ends:** a lead or quote that lands somewhere nobody is notified, or a status that never changes. Check every `catch` that swallows an error on a lead path; a lost lead is the most expensive bug on the site.
- **Speed to lead:** how long until a homeowner hears back. An instant, honest confirmation ("Kathy will call you within one business day") and a notification Kathy sees on her phone matter more than any design polish.
- **Manual reformatting:** copying content between Sanity, social posts, PDFs, and email by hand.
- **Chasing:** unsigned documents, unpaid invoices, unopened quotes. Look for reminders that could be automatic, with a person approving the send.
- **Seasonal crunch:** Christmas lights jobs pile up in a few weeks. Anything that removes per-job steps pays off most then.
- **Open Almanac tasks** that describe an operational chore.

## Proposing a change

For each idea give: today's steps (numbered), the proposed steps, who it helps (Kathy, the crew, Dallas), time saved per week as an honest range, what it costs to build (small / medium / large), and the risk. Rank by time saved over build cost.

Small, contained fixes on these paths can be a PR: a missing notification on a lead path, a clearer confirmation message, a missing `autocomplete` on a form. Anything that changes data flow, touches the database, auth, Stripe, or sends messages to customers goes in the report for Dallas to decide. Never propose sending messages to customers without a person approving each one.

## Privacy

Reports are public. Describe workflows and counts of steps, never customer names, contact details, amounts, or lead volumes.
