---
description: Use when checking a page or form for WCAG 2.2 AA problems (contrast, labels, keyboard, focus, alt text, touch targets), or when PageSpeed reports failing accessibility audits.
---

# Accessibility review

Start from `run_pagespeed`'s `failingAccessibilityAudits` and `audit_page_seo`'s image counts, then read the component code to find the cause.

## Checks (WCAG 2.2 AA)

- **Text alternatives (1.1.1):** informative images have meaningful `alt`; decorative ones have `alt=""`. Logo clouds and certification badges need the company name.
- **Contrast (1.4.3, 1.4.11):** body text 4.5:1, large text and UI parts 3:1. Watch light text on photos and the Golden Sun eyebrow (#ffd06b) on light surfaces; it is only for dark bands.
- **Labels (1.3.1, 3.3.2):** every input has a visible `<label>` or `aria-label`; placeholders are not labels. Required fields say so in text, not only with color or `*`.
- **Errors (3.3.1, 3.3.3):** errors are text, tied to the field with `aria-describedby`, and announced (`aria-live` or focus move).
- **Keyboard (2.1.1, 2.4.3, 2.4.7):** every control works with Tab, Enter, Space, and Escape; dialogs (Jobber, video, menus) trap and return focus; focus is visible.
- **Target size (2.5.8):** tap targets at least 24×24 CSS px, 44×44 for primary actions on mobile.
- **Headings and landmarks (1.3.1, 2.4.6):** one H1, no skipped levels, `main`, `nav`, and `footer` landmarks.
- **Motion (2.3.3):** shaders, marquees, and scroll animations respect `prefers-reduced-motion`.
- **Language (3.1.1):** `<html lang="en">`.

## Fixing

Most fixes are small and safe for a PR: missing `alt`, `aria-label` on icon buttons, `autocomplete` and `type` on inputs, a `prefers-reduced-motion` guard. Contrast changes touch the theme; propose them in the report with the exact token and ratio rather than changing `src/styles/` yourself.
