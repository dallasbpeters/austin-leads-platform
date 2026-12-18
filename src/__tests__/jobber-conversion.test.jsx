// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import JobberConversion from '@/components/jobber-conversion'

const SEND_TO = 'AW-18451619356/jpMeCNLT9fccEJy8td5E'

const conversionCalls = () =>
  window.gtag.mock.calls.filter(([command, event]) => command === 'event' && event === 'conversion')

const visit = (path) => {
  window.history.replaceState(null, '', path)
  render(createElement(JobberConversion))
}

describe(JobberConversion, () => {
  beforeEach(() => {
    window.gtag = vi.fn()
    window.sessionStorage.clear()
  })

  afterEach(() => {
    cleanup()
    delete window.gtag
    vi.useRealTimers()
  })

  it('sends the Google Ads conversion once after a Jobber submission', () => {
    visit('/thank-you?src=jobber')
    expect(conversionCalls()).toStrictEqual([['event', 'conversion', { send_to: SEND_TO }]])
  })

  it('removes ?src=jobber so a refresh does not count another lead', () => {
    visit('/thank-you?src=jobber&utm_source=google')
    expect(window.location.search).toBe('?utm_source=google')

    cleanup()
    render(createElement(JobberConversion))
    expect(conversionCalls()).toHaveLength(1)
  })

  it('does not count the same lead twice when the page loads twice in a row', () => {
    visit('/thank-you?src=jobber')
    cleanup()
    visit('/thank-you?src=jobber')
    expect(conversionCalls()).toHaveLength(1)
  })

  it('counts a new lead after the repeat window', () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ['Date'] })
    visit('/thank-you?src=jobber')
    cleanup()
    vi.setSystemTime(Date.now() + 60_000)
    visit('/thank-you?src=jobber')
    expect(conversionCalls()).toHaveLength(2)
  })

  it('does nothing on a plain visit to /thank-you', () => {
    visit('/thank-you')
    expect(conversionCalls()).toHaveLength(0)
  })

  it('queues the event on the dataLayer when gtag.js has not loaded yet', () => {
    delete window.gtag
    window.dataLayer = []
    window.history.replaceState(null, '', '/thank-you?src=jobber')
    render(createElement(JobberConversion))
    expect([...window.dataLayer.at(-1)]).toStrictEqual(['event', 'conversion', { send_to: SEND_TO }])
  })
})
