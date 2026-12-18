import { LEAD_SERVICE_OPTIONS } from '../leads/service-options.js'
import { hasJobberCredentials } from './auth.js'
import { assertNoJobberUserErrors, executeJobberQuery } from './client.js'
import { getJobberConnection, isJobberConnected } from './db.js'
import { findOrCreateJobberProperty } from './estimate.js'
import { findOrCreateJobberClient } from './sync.js'

/*
 * Sends the site's own service request form (service-request-form.jsx) to
 * Jobber as a Request, the same thing Jobber's embedded form made. The site
 * form replaced the embed because Jobber cannot redirect an embedded form, so
 * there was no way to count a finished request as a Google Ads conversion.
 *
 * Steps: find the client by email or make one, find or make their property
 * (the house), then make the Request with the visitor's answers.
 * requestCreate and its input shapes were checked against the live schema on
 * 2026-12-17 by introspection (a read-only query of the schema).
 */

const CREATE_REQUEST_MUTATION = `
  mutation CreateRequest($input: RequestCreateInput!) {
    requestCreate(input: $input) {
      request { id jobberWebUri }
      userErrors { message path }
    }
  }
`

/** The lead source Jobber shows on the request. */
const LEAD_SOURCE = 'Website'

const serviceLabel = (value) => LEAD_SERVICE_OPTIONS.find((option) => option.value === value)?.label || ''

/**
 * A stored lead -> Jobber request input. Pure, so it is tested without Jobber.
 * @param {object} lead The lead as /api/leads stores it, with the address in metadata.
 * @returns {{ customer: object, title: string, requestDetails: object }} What Jobber needs.
 */
export function leadToJobberRequest(lead) {
  const address = lead.metadata?.address || {}
  const service = serviceLabel(lead.serviceInterest)
  const items = [
    { label: 'What do you need help with?', answerText: service || 'Not sure yet' },
    { label: 'Tell us about your project', answerText: lead.notes || 'No details given' },
    { label: 'Sent from', answerText: `${lead.sourceDomain || ''}${lead.pagePath || ''}` },
  ]

  return {
    customer: {
      customerName: lead.fullName,
      customerEmail: lead.email,
      customerPhone: lead.phone || undefined,
      propertyAddress: address.street || undefined,
      propertyCity: address.city || undefined,
      propertyState: address.street ? 'TX' : undefined,
      propertyZip: address.zip || undefined,
    },
    title: service ? `${service} request` : 'Website request',
    requestDetails: { form: { sections: [{ label: 'Project details', items }] } },
  }
}

/**
 * Best-effort push. Never throws, so a Jobber problem can't lose the lead:
 * the lead is already stored and emailed before this runs.
 * @param {object} lead The stored lead.
 * @returns {Promise<{ status: string, reason?: string, jobberRequestId?: string }>} What happened.
 */
export async function sendServiceRequestToJobber(lead) {
  if (!hasJobberCredentials()) {
    return { status: 'skipped', reason: 'JOBBER_CLIENT_ID / JOBBER_CLIENT_SECRET are not set' }
  }
  const connection = await getJobberConnection().catch(() => null)
  if (!isJobberConnected(connection)) {
    return { status: 'skipped', reason: 'Jobber is not connected' }
  }

  try {
    const { customer, title, requestDetails } = leadToJobberRequest(lead)
    const clientId = await findOrCreateJobberClient({}, customer)
    const propertyId = await findOrCreateJobberProperty(clientId, customer)
    const data = await executeJobberQuery(CREATE_REQUEST_MUTATION, {
      input: { clientId, propertyId, title, leadSource: LEAD_SOURCE, requestDetails },
    })
    assertNoJobberUserErrors('requestCreate', data)
    return { status: 'created', jobberRequestId: data.requestCreate.request.id }
  } catch (error) {
    return { status: 'failed', reason: error instanceof Error ? error.message : String(error) }
  }
}
