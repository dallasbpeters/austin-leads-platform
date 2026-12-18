import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createLeadSubmission: vi.fn(async () => ({
    id: 'lead-1',
    created_at: '2026-12-17T12:00:00Z',
    status: 'new',
  })),
  sendLeadNotificationEmail: vi.fn(async () => ({ status: 'sent' })),
  sendServiceRequestToJobber: vi.fn(async () => ({ status: 'created', jobberRequestId: 'req-1' })),
  afterCallbacks: [],
}))

vi.mock(import('next/server'), async (importOriginal) => ({
  ...(await importOriginal()),
  after: (callback) => mocks.afterCallbacks.push(callback),
}))
vi.mock(import('@/lib/leads/db'), () => ({
  hasLeadDatabase: () => true,
  ensureLeadSubmissionsTable: async () => {},
  createLeadSubmission: mocks.createLeadSubmission,
}))
vi.mock(import('@/lib/leads/email'), () => ({ sendLeadNotificationEmail: mocks.sendLeadNotificationEmail }))
vi.mock(import('@/lib/jobber/request'), () => ({
  sendServiceRequestToJobber: mocks.sendServiceRequestToJobber,
}))

const { POST } = await import('@/app/api/leads/route')
const { leadToJobberRequest } = await vi.importActual('@/lib/jobber/request')

const LEAD = {
  fullName: 'Pat Example',
  email: 'pat@example.com',
  phone: '512-555-0100',
  siteSlug: 'texas-solar-and-roofing-pros',
  siteName: 'Texas Solar and Roofing Pros',
  sourceDomain: 'texassolarandroofingpros.com',
  pagePath: '/service-request',
  privacyAccepted: true,
}

const send = (extra = {}) =>
  POST(
    new Request('http://localhost/api/leads', {
      method: 'POST',
      body: JSON.stringify({ ...LEAD, ...extra }),
    }),
  )

describe('POST /api/leads from the service request form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.afterCallbacks.length = 0
    vi.spyOn(console, 'info').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  const serviceRequest = {
    requestType: 'service-request-form',
    serviceInterest: 'roofing',
    notes: 'Hail last week',
    address: { street: '100 Main St', city: 'Austin', zip: '78701' },
  }

  it('stores the lead with its address, emails it, and sends it to Jobber after the response', async () => {
    const response = await send(serviceRequest)
    expect(response.status).toBe(200)
    const stored = mocks.createLeadSubmission.mock.calls[0][0]
    expect(stored.metadata).toStrictEqual({
      address: { street: '100 Main St', city: 'Austin', zip: '78701' },
      form: 'service-request-form',
    })
    expect(mocks.sendLeadNotificationEmail).toHaveBeenCalledOnce()
    expect(mocks.sendServiceRequestToJobber).not.toHaveBeenCalled()

    await Promise.all(mocks.afterCallbacks.map((callback) => callback()))
    expect(mocks.sendServiceRequestToJobber).toHaveBeenCalledWith(expect.objectContaining({ id: 'lead-1' }))
  })

  it('needs a street address', async () => {
    const response = await send({ ...serviceRequest, address: { city: 'Austin' } })
    expect(response.status).toBe(400)
    expect(mocks.createLeadSubmission).not.toHaveBeenCalled()
  })

  it('drops a request whose hidden trap field was filled, and answers as if it worked', async () => {
    const response = await send({ ...serviceRequest, trap: 'https://spam.example' })
    expect(response.status).toBe(200)
    expect(mocks.createLeadSubmission).not.toHaveBeenCalled()
    expect(mocks.afterCallbacks).toHaveLength(0)
  })

  it('does not send other lead forms to Jobber', async () => {
    await send({ notes: 'Call me' })
    expect(mocks.createLeadSubmission).toHaveBeenCalledOnce()
    expect(mocks.afterCallbacks).toHaveLength(0)
  })
})

describe('leadToJobberRequest', () => {
  it('maps the lead to a Jobber client, property and request answers', () => {
    const request = leadToJobberRequest({
      ...LEAD,
      serviceInterest: 'roofing',
      notes: 'Hail last week',
      metadata: { address: { street: '100 Main St', city: 'Austin', zip: '78701' } },
    })
    expect(request.customer).toStrictEqual({
      customerName: 'Pat Example',
      customerEmail: 'pat@example.com',
      customerPhone: '512-555-0100',
      propertyAddress: '100 Main St',
      propertyCity: 'Austin',
      propertyState: 'TX',
      propertyZip: '78701',
    })
    expect(request.title).toBe('Roofing request')
    expect(request.requestDetails.form.sections[0].items).toStrictEqual([
      { label: 'What do you need help with?', answerText: 'Roofing' },
      { label: 'Tell us about your project', answerText: 'Hail last week' },
      { label: 'Sent from', answerText: 'texassolarandroofingpros.com/service-request' },
    ])
  })
})
