---
description: Use when reviewing a page, section, or the lead and estimate forms for usability problems (Nielsen's heuristics and the Laws of UX), or before proposing any UX change.
---

# UX review for the TSRP site

The goal of every page is a homeowner who trusts the company enough to ask for a free estimate. Review against that goal, not general taste.

## Procedure

1. Pick the flow: a landing path (search result → page → estimate form) or one page. Note who arrives there (a worried homeowner after a hail storm, a curious solar shopper, an insurance claim in progress).
2. Read the Sanity document for the page's content, then the components that render it (`src/components/`, sections in `src/components/platform/sections/` forward to them). The lead forms are `src/components/lead-capture-form.jsx`, `src/hooks/useLeadForm.js`, `src/components/booking-form.tsx`, `src/components/jobber-work-request-embed.jsx`, and the API at `src/app/api/leads/route.js`.
3. Use `run_pagespeed` for real timing and accessibility audits; code alone misses layout and speed.
4. Work through the checks below. File one finding per root cause.

## Checks

| Check | Heuristic / law | Look for |
| --- | --- | --- |
| The estimate CTA is obvious on mobile in the first screen | Visibility; Fitts's Law | CTA below the fold on a 390px viewport, small tap target, competing CTAs of equal weight |
| One primary action per section | Hick's Law; Minimalism | Two or three "primary" buttons side by side; nav over about 7 items |
| Forms ask only what the first call needs | Error prevention; Postel's Law | More than about 5 required fields, strict phone or ZIP formats, no `autocomplete`, `inputmode`, or `type="tel"` |
| Submitting shows progress and a clear next step | Visibility; Doherty Threshold; Peak-End | No disabled or loading state, a generic "thanks", no "what happens next and when" |
| Errors say what to fix, next to the field | Error recovery | Toasts for field errors, cleared inputs on failure, no `aria-describedby` |
| Words are the homeowner's | Real-world match | Internal terms (VOS, PPA, ITC, "pitch") without a plain explanation, enum values shown raw |
| Proof sits next to the ask | Trust; Proximity | Reviews, photos, warranties, and license details far from the form |
| Prices and timelines are honest | Real-world match | Ranges without "varies by roof, usage, utility, and carrier"; figures not in Sanity |
| Long guides help you find your place | Recognition; Goal-gradient | No table of contents, no "jump to the cost" link on long pages |

## Severity

- **Critical:** a homeowner can't request an estimate, or their request is lost.
- **Major:** they finish, but with confusion, rework, or doubt that costs leads.
- **Minor:** an annoyance with an easy workaround.
- **Advisory:** an improvement that blocks nothing.

## Output

For each finding: severity, heuristics, where (URL and element, or `file:line`), the problem from the homeowner's side, and the fix. Critical and Major fixes that are small and contained can become a PR; the rest go in the report under "Needs a person". Visual or layout changes need Dallas's design eye, so propose them, don't ship them.
