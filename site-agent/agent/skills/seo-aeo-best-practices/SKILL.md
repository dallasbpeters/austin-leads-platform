---
name: seo-aeo-best-practices
description: SEO and AEO best practices for metadata, Open Graph, sitemaps, robots.txt, hreflang, JSON-LD structured data, EEAT, and content optimized for search engines and AI answer surfaces. Use this skill when implementing page SEO, technical SEO, schema markup, international SEO, AI-overview readiness, or improving content for Google, ChatGPT, Perplexity, and similar assistants.
---

# SEO & AEO Best Practices

Principles for optimizing content for both traditional search engines (SEO) and AI-powered answer engines (AEO). Includes Google's EEAT guidelines and structured data implementation.

## When to Apply

Reference these guidelines when:
- Implementing metadata and Open Graph tags
- Creating sitemaps and robots.txt
- Adding JSON-LD structured data
- Optimizing content for featured snippets
- Preparing content for AI assistants (ChatGPT, Perplexity, etc.)
- Evaluating content quality using EEAT principles

## Core Concepts

### SEO (Search Engine Optimization)
Optimizing content to rank well in traditional search results (Google, Bing).

### AEO (Answer Engine Optimization)
Optimizing content to be selected as authoritative answers by AI systems.

### EEAT (Experience, Expertise, Authoritativeness, Trustworthiness)
Google's framework for evaluating content quality.

## References

Start with the one reference that matches the task, such as technical SEO, structured data, EEAT, or AI-answer readiness. See `references/` for detailed guidance:
- `references/eeat-principles.md` — EEAT implementation and author schema
- `references/structured-data.md` — JSON-LD patterns (Article, FAQ, Breadcrumb, Product)
- `references/technical-seo.md` — Technical SEO checklist (metadata, sitemaps, hreflang, robots.txt)
- `references/aeo-considerations.md` — AI/AEO considerations (AI Overviews, crawler management)

## For this site

_Copied from Sanity's agent toolkit (MIT, see LICENSE). This section is specific to Texas Solar and Roofing Pros._

- This is a **local service business**. The searches that matter are "roof replacement Austin", "solar installer Round Rock", "hail damage roof inspection Georgetown" and their question forms ("how much does a new roof cost in Austin"). Titles lead with the service, then the city: `Roof Replacement in Austin, TX | Texas Solar and Roofing Pros` (trim the brand first if it runs over 60 characters).
- Check for `RoofingContractor` or `LocalBusiness` JSON-LD with name, phone, address or `areaServed` counties, and `sameAs` profiles. Location pages should name the city and county in the H1, the title, and the first paragraph.
- FAQ sections are the best AEO asset on the site: each answer should open with the direct answer in one or two sentences (a number with "varies by roof, usage, utility, and carrier"), then the detail. `FAQPage` JSON-LD should match the visible questions word for word.
- Guides are where EEAT lives: a named author or crew lead, a reviewed or updated date, and first-hand photos beat stock.
- Metadata in Sanity (`seo.title`, `seo.description`) overrides the computed defaults. Fix one page with `propose_sanity_seo_draft`; fix a pattern across many pages (a template that drops the city, say) in code with a PR.
- Never write about the federal solar tax credit. It expired December 31, 2025.
