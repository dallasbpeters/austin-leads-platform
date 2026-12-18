import { after, NextResponse } from 'next/server'

import { sendServiceRequestToJobber } from '@/lib/jobber/request'
import { createLeadSubmission, ensureLeadSubmissionsTable, hasLeadDatabase } from '@/lib/leads/db'
import { sendLeadNotificationEmail } from '@/lib/leads/email'
import { SERVICE_REQUEST_FORM } from '@/lib/leads/source-types'

function badRequest(message, status = 400) {
  return NextResponse.json({ error: message }, { status })
}

function normalizeEmail(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
}

function normalizeString(value) {
  return String(value || '').trim()
}

/** The house address the service request form asks for; other forms send none. */
function normalizeAddress(value) {
  const street = normalizeString(value?.street)
  const city = normalizeString(value?.city)
  const zip = normalizeString(value?.zip)
  return street || city || zip ? { street, city, zip } : null
}

export async function POST(request) {
  if (!hasLeadDatabase()) {
    return badRequest('Lead database is not configured.', 503)
  }

  const payload = await request.json().catch(() => null)

  if (!payload) {
    return badRequest('Invalid request body.')
  }

  // A hidden field people never see; a bot fills it. Answer as if it worked so the bot moves on.
  if (normalizeString(payload.trap)) {
    console.info('Lead submission dropped by the spam trap.', { pagePath: normalizeString(payload.pagePath) })
    return NextResponse.json({ ok: true })
  }

  const isServiceRequest = payload.requestType === SERVICE_REQUEST_FORM
  const address = normalizeAddress(payload.address)

  const fullName = normalizeString(payload.fullName)
  const email = normalizeEmail(payload.email)
  const phone = normalizeString(payload.phone)
  const siteSlug = normalizeString(payload.siteSlug)
  const siteName = normalizeString(payload.siteName)
  const sourceDomain = normalizeString(payload.sourceDomain)
  const pagePath = normalizeString(payload.pagePath || '/')
  const privacyAccepted = payload.privacyAccepted === true

  if (!fullName) {
    return badRequest('Full name is required.')
  }

  if (!email || !email.includes('@')) {
    return badRequest('A valid email address is required.')
  }

  if (!siteSlug || !siteName || !sourceDomain) {
    return badRequest('Lead source context is incomplete.', 422)
  }

  if (isServiceRequest && !address?.street) {
    return badRequest('A street address is required.')
  }

  if (!privacyAccepted) {
    return badRequest('You must agree to be contacted to submit this form.')
  }

  await ensureLeadSubmissionsTable()

  const leadInput = {
    fullName,
    email,
    phone,
    notes: normalizeString(payload.notes),
    sourceType: normalizeString(payload.sourceType) || 'consultation',
    sourceSection: normalizeString(payload.sourceSection),
    serviceInterest: normalizeString(payload.serviceInterest),
    siteSlug,
    siteName,
    sourceDomain,
    pagePath,
    pageTitle: normalizeString(payload.pageTitle),
    metadata: {
      ...payload.metadata,
      ...(address ? { address } : {}),
      ...(isServiceRequest ? { form: SERVICE_REQUEST_FORM } : {}),
    },
  }

  const submission = await createLeadSubmission(leadInput)
  console.info('Lead submission stored.', {
    leadId: submission.id,
    siteSlug: leadInput.siteSlug,
    siteName: leadInput.siteName,
    pagePath: leadInput.pagePath,
    serviceInterest: leadInput.serviceInterest || null,
    sourceSection: leadInput.sourceSection || null,
    sourceType: leadInput.sourceType,
  })

  let notification = { status: 'skipped' }

  try {
    notification = await sendLeadNotificationEmail({
      ...leadInput,
      id: submission.id,
      createdAt: submission.created_at,
      status: submission.status,
    })
    console.info('Lead notification result.', {
      leadId: submission.id,
      notification,
    })
  } catch (error) {
    console.error('Lead notification email failed.', {
      leadId: submission.id,
      message: error instanceof Error ? error.message : String(error),
    })
  }

  // The service request form replaced Jobber's embed, so its leads become Jobber Requests.
  // After the response, so Jobber never slows the visitor down or loses the lead.
  if (isServiceRequest) {
    after(async () => {
      const jobber = await sendServiceRequestToJobber({ ...leadInput, id: submission.id })
      const log = jobber.status === 'failed' ? console.error : console.info
      log('Lead Jobber request.', { leadId: submission.id, ...jobber })
    })
  }

  return NextResponse.json({
    ok: true,
    submission: {
      id: submission.id,
      createdAt: submission.created_at,
      status: submission.status,
    },
    notification,
  })
}
