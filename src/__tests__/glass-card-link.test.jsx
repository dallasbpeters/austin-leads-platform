// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import GlassCardLink from '@/components/glass-card-link'

const navigate = vi.fn()
const linkStatus = { pending: false }

vi.mock(import('next/link'), () => ({
  default: ({ href, onClick, children, ...props }) => (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        onClick(event)
        if (!event.defaultPrevented) {
          event.preventDefault()
          navigate(href)
        }
      }}
    >
      {children}
    </a>
  ),
  useLinkStatus: () => linkStatus,
}))

const card = () => screen.getByRole('link', { name: /see how it works/i })

describe(GlassCardLink, () => {
  afterEach(() => {
    cleanup()
    navigate.mockClear()
    linkStatus.pending = false
  })

  it('starts the navigation once when the card is tapped many times quickly', () => {
    render(<GlassCardLink href="/detach-reset" label="See how it works" />)

    for (let tap = 0; tap < 8; tap += 1) {
      fireEvent.click(card())
    }

    expect(navigate).toHaveBeenCalledExactlyOnceWith('/detach-reset')
  })

  it('accepts a new tap after the pending navigation ends', () => {
    const { rerender } = render(<GlassCardLink href="/detach-reset" label="See how it works" />)
    fireEvent.click(card())

    linkStatus.pending = true
    rerender(<GlassCardLink href="/detach-reset" label="See how it works" />)
    fireEvent.click(card())
    linkStatus.pending = false
    rerender(<GlassCardLink href="/detach-reset" label="See how it works" />)
    fireEvent.click(card())

    expect(navigate).toHaveBeenCalledTimes(2)
  })

  it('covers the screen with a loading status only while the navigation is pending', () => {
    const { rerender } = render(<GlassCardLink href="/detach-reset" label="See how it works" />)
    expect(screen.queryByRole('status')).toBeNull()

    linkStatus.pending = true
    rerender(<GlassCardLink href="/detach-reset" label="See how it works" />)

    expect(screen.getByRole('status').textContent).toBe('Loading the page')
  })

  it('does not block repeat taps on a link to a section of the same page', () => {
    render(<GlassCardLink href="#reviews" label="See how it works" />)

    fireEvent.click(card())
    fireEvent.click(card())

    expect(navigate).toHaveBeenCalledTimes(2)
  })
})
