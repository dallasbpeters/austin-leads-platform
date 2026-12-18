'use client'

import { useEffect } from 'react'

/*
 * Google Ads lead conversion for a finished service request.
 *
 * The site's request form (service-request-form.jsx) opens
 * /thank-you?src=jobber after a good submission, and Jobber's own request
 * pages redirect there too. The conversion fires once, then ?src=jobber is
 * removed so a refresh does not count the lead again.
 */
const ADS_CONVERSION_SEND_TO = 'AW-18451619356/jpMeCNLT9fccEJy8td5E'
const SOURCE_PARAM = 'src'
const SOURCE_VALUE = 'jobber'
const SENT_AT_KEY = 'jobber-conversion-sent-at'
/** A second load this soon after a conversion is the same lead arriving twice. */
const REPEAT_WINDOW_MS = 30_000

/** Where the service request form sends the visitor after a good submission. */
export const JOBBER_THANK_YOU_PATH = `/thank-you?${SOURCE_PARAM}=${SOURCE_VALUE}`

/** Removes ?src=jobber, so a refresh or a shared link does not count another lead. */
const removeSourceParam = (url) => {
  url.searchParams.delete(SOURCE_PARAM)
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

const sentRecently = () => {
  try {
    const sentAt = Number(window.sessionStorage.getItem(SENT_AT_KEY))
    return Date.now() - sentAt < REPEAT_WINDOW_MS
  } catch {
    return false
  }
}

const rememberSent = () => {
  try {
    window.sessionStorage.setItem(SENT_AT_KEY, String(Date.now()))
  } catch {
    // Private mode can refuse storage; the URL clean-up still stops repeats on refresh.
  }
}

/** Queues the event even when gtag.js has not loaded yet; gtag.js reads the queue when it starts. */
const sendConversion = () => {
  window.dataLayer ||= []
  const gtag =
    typeof window.gtag === 'function'
      ? window.gtag
      : function gtag() {
          // gtag.js expects the arguments object itself, not an array.
          // oxlint-disable-next-line prefer-rest-params
          window.dataLayer.push(arguments)
        }
  gtag('event', 'conversion', { send_to: ADS_CONVERSION_SEND_TO })
}

/** Sends the Google Ads conversion on /thank-you, only after a service request. Renders nothing. */
const JobberConversion = () => {
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get(SOURCE_PARAM) !== SOURCE_VALUE) {
      return
    }
    removeSourceParam(url)
    if (sentRecently()) {
      return
    }
    rememberSent()
    sendConversion()
  }, [])

  return null
}

export default JobberConversion
