'use client'

import { ArrowUpRight } from 'iconoir-react'
import Link, { useLinkStatus } from 'next/link'
import { useCallback, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { resolveSectionAnchor } from '@/components/platform/public-site-utils'

/** The section id a link points to on the current page, or null for a link to another page. */
function samePageHashId(href) {
  const url = new URL(href, window.location.href)
  if (!url.hash || url.origin !== window.location.origin || url.pathname !== window.location.pathname) {
    return null
  }
  return decodeURIComponent(url.hash.slice(1))
}

const elementWithId = (id) => document.querySelector(`#${CSS.escape(id)}`)

/*
 * A Sanity link to a section that was renamed ("#calculator-see-what-solar-could-save")
 * matches no id, and the tap does nothing. Send it to the section of the same type.
 */
function scrollToRenamedSection(event, href) {
  const id = samePageHashId(href)
  if (!id || elementWithId(id)) {
    return
  }
  const pageIds = Array.from(document.querySelectorAll('[id]'), (element) => element.id)
  const targetId = resolveSectionAnchor(id, pageIds)
  if (!targetId) {
    return
  }
  event.preventDefault()
  elementWithId(targetId).scrollIntoView()
  window.history.pushState(null, '', `#${targetId}`)
}

/** Whether a plain tap on the link loads another page (not a section of this page, not a new tab). */
function startsPageChange(event, href) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return false
  }
  const url = new URL(href, window.location.href)
  return url.origin === window.location.origin && url.pathname !== window.location.pathname
}

/*
 * A page can take a few seconds to load its scripts on a phone, and until then the
 * old page stays on screen. Cover the screen at once so the tap is not repeated.
 * The cover is client-only: a route loading.js would put the server HTML of every
 * public page behind a Suspense fallback that needs JavaScript to swap.
 */
function PendingCover() {
  return createPortal(
    <output className="solar-hero__glass-link-cover">
      <span className="solar-hero__glass-link-cover-spinner" aria-hidden="true" />
      <span className="sr-only">Loading the page</span>
    </output>,
    document.body,
  )
}

function LinkIcon({ onIdle }) {
  const { pending } = useLinkStatus()
  useEffect(() => {
    if (!pending) {
      onIdle()
    }
  }, [pending, onIdle])
  return (
    <>
      <span className="solar-hero__glass-link-icon" data-pending={pending || undefined} aria-hidden="true">
        <ArrowUpRight strokeWidth={2} />
      </span>
      {pending ? <PendingCover /> : null}
    </>
  )
}

/* Longest time repeat taps are ignored, so a navigation that never reports pending cannot leave the link dead. */
const MAX_IGNORE_TAPS_MS = 5000

export default function GlassCardLink({ href, label }) {
  // Set on the first tap, before the pending state renders, so that quick repeat taps do not start the navigation again.
  const navigationStartedAt = useRef(null)
  const clearNavigation = useCallback(() => {
    navigationStartedAt.current = null
  }, [])

  const handleClick = (event) => {
    const startedAt = navigationStartedAt.current
    if (startedAt !== null && event.timeStamp - startedAt < MAX_IGNORE_TAPS_MS) {
      event.preventDefault()
      return
    }
    scrollToRenamedSection(event, href)
    navigationStartedAt.current = startsPageChange(event, href) ? event.timeStamp : null
  }

  return (
    <Link href={href} className="solar-hero__glass-link" onClick={handleClick}>
      <span className="solar-hero__glass-link-label">{label}</span>
      <LinkIcon onIdle={clearNavigation} />
    </Link>
  )
}
