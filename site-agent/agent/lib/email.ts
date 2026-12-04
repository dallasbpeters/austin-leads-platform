/** Sends the run report by email through Resend, so Dallas gets a real notification. */
import { marked } from 'marked'

import { config } from './config.ts'

export function emailStatus(): { ok: true } | { ok: false; reason: string } {
  if (!config.email.resendKey) return { ok: false, reason: 'RESEND_API_KEY is not set' }
  if (!config.email.from) return { ok: false, reason: 'REPORT_EMAIL_FROM (or RESEND_FROM_EMAIL) is not set' }
  if (config.email.to.length === 0) return { ok: false, reason: 'REPORT_EMAIL_TO is not set' }
  return { ok: true }
}

const wrap = (inner: string, issueUrl?: string) => `<!doctype html><html><body style="margin:0;background:#f9f7f4">
<div style="max-width:680px;margin:0 auto;padding:24px;font-family:Helvetica,Arial,sans-serif;color:#0f172a;line-height:1.5;font-size:15px">
<p style="font-family:'JetBrains Mono',Menlo,monospace;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#62748e;margin:0 0 8px">Site agent</p>
${inner}
${issueUrl ? `<p style="margin-top:28px"><a href="${issueUrl}" style="background:#de1017;color:#fff;padding:10px 16px;border-radius:.75rem;text-decoration:none;display:inline-block">Open the report on GitHub</a></p>` : ''}
</div></body></html>`

/**
 * The sender as Resend wants it. RESEND_FROM_EMAIL is often already
 * "Name <address>" (the site writes it that way); wrapping that again as
 * "Site Agent <Name <address>>" is refused with a 422, so it is used as is.
 */
export function senderOf(from: string, name: string): string {
  return from.includes('<') ? from.trim() : `${name} <${from.trim()}>`
}

export async function sendReportEmail(subject: string, markdown: string, issueUrl?: string): Promise<{ sent: boolean; reason?: string; id?: string }> {
  const status = emailStatus()
  if (!status.ok) return { sent: false, reason: status.reason }
  const html = wrap(
    (await marked.parse(markdown, { gfm: true }))
      .replaceAll('<table>', '<table style="border-collapse:collapse;width:100%;font-size:13px">')
      .replaceAll('<th>', '<th style="text-align:left;border-bottom:1px solid #e2e8f0;padding:6px">')
      .replaceAll('<td>', '<td style="border-bottom:1px solid #f1f5f9;padding:6px">'),
    issueUrl,
  )
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${config.email.resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: senderOf(config.email.from ?? '', config.email.fromName),
      to: config.email.to,
      subject,
      html,
      text: issueUrl ? `${markdown}\n\n${issueUrl}` : markdown,
    }),
  })
  const payload = (await response.json().catch(() => ({}))) as { id?: string; message?: string }
  if (!response.ok) return { sent: false, reason: `Resend returned ${response.status}: ${payload.message ?? ''}`.trim() }
  return { sent: true, id: payload.id }
}
