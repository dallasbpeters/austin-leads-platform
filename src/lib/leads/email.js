import { Resend } from 'resend'

import { getLeadRoutingSettings } from './settings'
import { ROOFER_INTRODUCTION } from './source-types'

const getResendApiKey = () => {
  return process.env.RESEND_API_KEY?.trim() || ''
}

const escapeHtml = (value) => {
  return String(value || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const formatValue = (value, fallback = 'Not provided') => {
  return value ? String(value).trim() : fallback
}

const formatSubmittedAt = (value) => {
  const date = value ? new Date(value) : new Date()

  if (Number.isNaN(date.getTime())) {
    return 'Unknown'
  }

  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Chicago',
  }).format(date)
}

const formatAddress = (address) => {
  if (!address) {
    return ''
  }
  return [address.street, address.city, address.zip].filter(Boolean).join(', ')
}

const buildLeadRows = (lead) => {
  return [
    ['Name', lead.fullName],
    ['Email', lead.email],
    ['Phone', lead.phone],
    // Only the service request form asks for an address.
    ...(lead.metadata?.address ? [['Address', formatAddress(lead.metadata.address)]] : []),
    ['Service interest', lead.serviceInterest],
    ['Lead type', lead.sourceType],
    ['Section', lead.sourceSection],
    ['Site', lead.siteName],
    ['Domain', lead.sourceDomain],
    ['Page', lead.pagePath],
    ['Page title', lead.pageTitle],
    ['Submitted', formatSubmittedAt(lead.createdAt)],
    ['Notes', lead.notes],
  ]
}

const buildTemplateVariables = (lead) => {
  return {
    leadName: formatValue(lead.fullName, ''),
    leadEmail: formatValue(lead.email, ''),
    leadPhone: formatValue(lead.phone),
    leadAddress: formatValue(formatAddress(lead.metadata?.address)),
    serviceInterest: formatValue(lead.serviceInterest),
    leadType: formatValue(lead.sourceType),
    sourceSection: formatValue(lead.sourceSection),
    siteName: formatValue(lead.siteName),
    sourceDomain: formatValue(lead.sourceDomain),
    pagePath: formatValue(lead.pagePath),
    pageTitle: formatValue(lead.pageTitle),
    submittedAt: formatSubmittedAt(lead.createdAt),
    notes: formatValue(lead.notes),
  }
}

const buildHtmlBody = (lead) => {
  const rows = buildLeadRows(lead)
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:10px 12px;border:1px solid #d8dee5;background:#f7f8fa;font-weight:600;vertical-align:top;">${escapeHtml(label)}</td>
          <td style="padding:10px 12px;border:1px solid #d8dee5;vertical-align:top;">${escapeHtml(formatValue(value))}</td>
        </tr>
      `,
    )
    .join('')

  return `
    <div style="background:#f3efe8;padding:32px;font-family:Manrope,Arial,sans-serif;color:#10202b;">
      <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #d8dee5;border-radius:18px;overflow:hidden;">
        <div style="padding:24px 28px;background:linear-gradient(135deg,#10202b 0%,#1b4158 100%);color:#ffffff;">
          <div style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;opacity:0.72;">New lead submission</div>
          <h1 style="margin:10px 0 0;font-size:32px;line-height:1.1;">${escapeHtml(lead.fullName)}</h1>
        </div>
        <div style="padding:24px 28px;">
          <p style="margin:0 0 18px;font-size:16px;line-height:1.6;color:#375062;">
            A new lead came in from ${escapeHtml(lead.siteName)}. Review the details below and follow up directly with the homeowner.
          </p>
          <table style="width:100%;border-collapse:collapse;font-size:15px;line-height:1.5;">
            ${rows}
          </table>
        </div>
      </div>
    </div>
  `
}

const buildTextBody = (lead) => {
  const lines = buildLeadRows(lead).map(([label, value]) => `${label}: ${formatValue(value)}`)

  return ['New lead submission', '', ...lines].join('\n')
}

export const hasLeadEmailProvider = () => {
  return Boolean(getResendApiKey())
}

const formatFromAddress = (settings) => {
  if (!settings.fromEmail) {
    return ''
  }

  return settings.fromName ? `${settings.fromName} <${settings.fromEmail}>` : settings.fromEmail
}

/*
 * Lead types that go to their own inbox instead of the usual lead recipient.
 * Chosen on the server by type, so a form can never pick where mail goes.
 */
const RECIPIENT_BY_SOURCE_TYPE = {
  [ROOFER_INTRODUCTION]: 'info@texassolarandroofingpros.com',
}
const SUBJECT_BY_SOURCE_TYPE = {
  [ROOFER_INTRODUCTION]: 'Roofer introduction request',
}

export const sendLeadNotificationEmail = async (lead) => {
  const routing = await getLeadRoutingSettings()
  const settings = {
    ...routing,
    notificationToEmail: RECIPIENT_BY_SOURCE_TYPE[lead.sourceType] || routing.notificationToEmail,
    subjectPrefix: SUBJECT_BY_SOURCE_TYPE[lead.sourceType] || routing.subjectPrefix,
  }
  const logContext = {
    leadId: lead.id || null,
    siteSlug: lead.siteSlug,
    siteName: lead.siteName,
    pagePath: lead.pagePath,
    serviceInterest: lead.serviceInterest || null,
    emailNotificationsEnabled: settings.emailNotificationsEnabled,
    hasResendApiKey: hasLeadEmailProvider(),
    hasFromEmail: Boolean(settings.fromEmail),
    hasNotificationToEmail: Boolean(settings.notificationToEmail),
    hasTemplateId: Boolean(settings.resendTemplateId),
    fromEmail: settings.fromEmail || null,
    notificationToEmail: settings.notificationToEmail || null,
  }

  if (!settings.emailNotificationsEnabled) {
    console.info('Lead notification email skipped.', {
      ...logContext,
      reason: 'Lead email notifications are disabled.',
    })
    return {
      status: 'skipped',
      reason: 'Lead email notifications are disabled.',
    }
  }

  if (!hasLeadEmailProvider()) {
    console.warn('Lead notification email skipped.', {
      ...logContext,
      reason: 'Resend API key is not configured.',
    })
    return {
      status: 'skipped',
      reason: 'Resend API key is not configured.',
    }
  }

  if (!settings.fromEmail) {
    console.warn('Lead notification email skipped.', {
      ...logContext,
      reason: 'Sender email is not configured.',
    })
    return {
      status: 'skipped',
      reason: 'Sender email is not configured.',
    }
  }

  if (!settings.notificationToEmail) {
    console.warn('Lead notification email skipped.', {
      ...logContext,
      reason: 'Lead recipient email is not configured.',
    })
    return {
      status: 'skipped',
      reason: 'Lead recipient email is not configured.',
    }
  }

  const resend = new Resend(getResendApiKey())
  const basePayload = {
    from: formatFromAddress(settings),
    to: [settings.notificationToEmail],
    replyTo: lead.email,
    subject: `${settings.subjectPrefix}: ${lead.fullName} (${lead.siteName})`,
  }

  console.info('Sending lead notification email via Resend.', {
    ...logContext,
    from: basePayload.from,
    to: basePayload.to,
    subject: basePayload.subject,
  })

  const { data, error } = settings.resendTemplateId
    ? await resend.emails.send({
        ...basePayload,
        template: {
          id: settings.resendTemplateId,
          variables: buildTemplateVariables(lead),
        },
      })
    : await resend.emails.send({
        ...basePayload,
        html: buildHtmlBody(lead),
        text: buildTextBody(lead),
      })

  if (error) {
    console.error('Resend returned an error for lead notification email.', {
      ...logContext,
      subject: basePayload.subject,
      error,
    })
    throw new Error(error.message || 'Unable to send lead notification email.')
  }

  console.info('Lead notification email sent via Resend.', {
    ...logContext,
    subject: basePayload.subject,
    resendId: data?.id || null,
  })

  return {
    status: 'sent',
    id: data?.id || null,
  }
}
