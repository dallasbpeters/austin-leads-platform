'use client'

import { useRouter } from 'next/navigation'
import { useId, useState } from 'react'

import { JOBBER_THANK_YOU_PATH } from '@/components/jobber-conversion'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { trackAnalyticsEvent } from '@/lib/analytics/client'
import { LEAD_SERVICE_OPTIONS, normalizeLeadServiceInterest } from '@/lib/leads/service-options'
import { SERVICE_REQUEST_FORM } from '@/lib/leads/source-types'
import { submitLead } from '@/services/leads'

/*
 * The site's own request form, in place of Jobber's embedded form. Jobber
 * cannot redirect an embedded form after a submission, so a finished request
 * could not be counted as a Google Ads conversion. This form posts to
 * /api/leads, which stores and emails the lead and makes the same Request in
 * Jobber through the API. Then it opens /thank-you?src=jobber, where
 * jobber-conversion.jsx sends the conversion.
 */

const emptyForm = (serviceInterest) => ({
  fullName: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  zip: '',
  serviceInterest: normalizeLeadServiceInterest(serviceInterest),
  notes: '',
  trap: '',
})

const analyticsParams = (context, form) => ({
  form_id: SERVICE_REQUEST_FORM,
  lead_type: context?.sourceType || 'service-request',
  source_section: context?.sourceSection || 'unknown',
  site_slug: context?.siteSlug || 'unknown',
  page_path: context?.pagePath || window.location.pathname,
  service_interest: form.serviceInterest,
})

/**
 * @param {object} props
 * @param {object} props.context Lead context: site, page and source, as the other lead forms take it.
 * @param {string} [props.submitLabel] The button text.
 * @param {string} [props.className] Extra classes for the form.
 */
export default function ServiceRequestForm({
  context,
  submitLabel = 'Request a free estimate',
  className = '',
}) {
  const router = useRouter()
  const fieldId = useId()
  const [form, setForm] = useState(() => emptyForm(context?.serviceInterest))
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const sending = status === 'sending' || status === 'sent'

  const setField = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }))
  const id = (name) => `${fieldId}-${name}`

  const handleSubmit = async (event) => {
    event.preventDefault()
    setStatus('sending')
    setError('')
    trackAnalyticsEvent('lead_submit_attempt', analyticsParams(context, form))

    try {
      await submitLead({
        ...context,
        requestType: SERVICE_REQUEST_FORM,
        sourceType: context?.sourceType || 'service-request',
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        address: { street: form.street, city: form.city, zip: form.zip },
        serviceInterest: form.serviceInterest,
        notes: form.notes,
        trap: form.trap,
        pagePath: context?.pagePath || window.location.pathname,
        pageTitle: context?.pageTitle || document.title,
        // The consent line sits above the button; sending the form is agreeing to it.
        privacyAccepted: true,
      })
      trackAnalyticsEvent('generate_lead', analyticsParams(context, form))
      setStatus('sent')
      router.push(JOBBER_THANK_YOU_PATH)
    } catch (submitError) {
      trackAnalyticsEvent('lead_submit_error', analyticsParams(context, form))
      setStatus('error')
      setError(
        submitError instanceof Error && submitError.message
          ? submitError.message
          : 'We could not send your request. Please try again, or call us.',
      )
    }
  }

  return (
    <form className={`request-form ${className}`} onSubmit={handleSubmit} aria-busy={sending}>
      <div className="request-form__field request-form__field--wide">
        <label htmlFor={id('name')} className="request-form__label">
          Name
        </label>
        <input
          id={id('name')}
          className="request-form__input"
          type="text"
          autoComplete="name"
          required
          value={form.fullName}
          onChange={setField('fullName')}
        />
      </div>
      <div className="request-form__field">
        <label htmlFor={id('email')} className="request-form__label">
          Email
        </label>
        <input
          id={id('email')}
          className="request-form__input"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={setField('email')}
        />
      </div>
      <div className="request-form__field">
        <label htmlFor={id('phone')} className="request-form__label">
          Phone
        </label>
        <input
          id={id('phone')}
          className="request-form__input"
          type="tel"
          autoComplete="tel"
          required
          value={form.phone}
          onChange={setField('phone')}
        />
      </div>
      <div className="request-form__field request-form__field--wide">
        <label htmlFor={id('street')} className="request-form__label">
          Street address
        </label>
        <input
          id={id('street')}
          className="request-form__input"
          type="text"
          autoComplete="address-line1"
          required
          value={form.street}
          onChange={setField('street')}
        />
      </div>
      <div className="request-form__field">
        <label htmlFor={id('city')} className="request-form__label">
          City
        </label>
        <input
          id={id('city')}
          className="request-form__input"
          type="text"
          autoComplete="address-level2"
          value={form.city}
          onChange={setField('city')}
        />
      </div>
      <div className="request-form__field">
        <label htmlFor={id('zip')} className="request-form__label">
          ZIP code
        </label>
        <input
          id={id('zip')}
          className="request-form__input"
          type="text"
          inputMode="numeric"
          autoComplete="postal-code"
          pattern="[0-9]{5}"
          title="A 5-digit ZIP code"
          value={form.zip}
          onChange={setField('zip')}
        />
      </div>
      <div className="request-form__field request-form__field--wide">
        <label htmlFor={id('service')} className="request-form__label">
          What do you need help with?
        </label>
        <Select
          name="serviceInterest"
          value={form.serviceInterest}
          onValueChange={(value) => setForm((current) => ({ ...current, serviceInterest: value }))}
        >
          <SelectTrigger id={id('service')} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {LEAD_SERVICE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="request-form__field request-form__field--wide">
        <label htmlFor={id('notes')} className="request-form__label">
          Tell us about your project
        </label>
        <textarea
          id={id('notes')}
          className="request-form__input request-form__textarea"
          rows={4}
          placeholder="Roof age, storm damage, your monthly electric bill, or anything else we should know."
          value={form.notes}
          onChange={setField('notes')}
        />
      </div>
      {/* People never see this field. A bot fills it, and /api/leads drops the request. */}
      <div className="request-form__trap" aria-hidden="true">
        <label htmlFor={id('trap')}>Leave this empty</label>
        <input
          id={id('trap')}
          name="hp_check"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={form.trap}
          onChange={setField('trap')}
        />
      </div>
      <p className="request-form__consent">
        Free estimate, no commitment. By sending this, you agree we can call, text or email you about your
        request.
      </p>
      <button type="submit" className="request-form__submit" disabled={sending}>
        {sending ? 'Sending…' : submitLabel}
      </button>
      {status === 'error' ? (
        <p className="request-form__error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  )
}
