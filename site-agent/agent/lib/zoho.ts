/** Read-only Zoho client: Sheet, WorkDrive, and CRM. Mirrors src/lib/zoho in the site. */
import { config } from './config.ts'

let cached: { token: string; expiresAt: number } | null = null

export function zohoConfigured(): boolean {
  return Boolean(config.zoho.clientId && config.zoho.clientSecret && config.zoho.refreshToken)
}

export async function zohoToken(): Promise<string> {
  if (!zohoConfigured()) throw new Error('Zoho is not configured: set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET and ZOHO_REFRESH_TOKEN.')
  if (cached && Date.now() < cached.expiresAt - 60_000) return cached.token
  const response = await fetch(`${config.zoho.accountsUrl}/oauth/v2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: config.zoho.clientId!,
      client_secret: config.zoho.clientSecret!,
      refresh_token: config.zoho.refreshToken!,
    }),
  })
  const payload = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string }
  if (!response.ok || !payload.access_token) throw new Error(`Zoho token refresh failed (${response.status}): ${payload.error ?? 'unknown error'}`)
  cached = { token: payload.access_token, expiresAt: Date.now() + (payload.expires_in ?? 3600) * 1000 }
  return cached.token
}

const auth = async () => ({ Authorization: `Zoho-oauthtoken ${await zohoToken()}` })

/** All rows of one worksheet, as header-keyed records. */
export async function fetchWorksheet(resourceId: string, worksheet: string): Promise<Record<string, unknown>[]> {
  const response = await fetch(`${config.zoho.sheetApiUrl}/api/v2/${resourceId}`, {
    method: 'POST',
    headers: { ...(await auth()), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ method: 'worksheet.records.fetch', worksheet_name: worksheet, header_row: '1' }),
  })
  const payload = (await response.json().catch(() => ({}))) as { status?: string; records?: Record<string, unknown>[]; error_message?: string }
  if (!response.ok || payload.status === 'failure') throw new Error(`Zoho Sheet read failed (${response.status}): ${payload.error_message ?? 'unknown error'}`)
  return (payload.records ?? []).map(({ row_index: _row, ...rest }) => rest)
}

type WorkDriveItem = { id: string; attributes: { name: string; type?: string; is_folder?: boolean; extn?: string; modified_time_in_millisecond?: number } }

export async function listWorkDrive(folderId: string, max = 1000): Promise<WorkDriveItem[]> {
  const items: WorkDriveItem[] = []
  for (let offset = 0; offset < max; offset += 50) {
    const response = await fetch(`${config.zoho.workdriveApiUrl}/api/v1/files/${folderId}/files?page%5Blimit%5D=50&page%5Boffset%5D=${offset}`, {
      headers: { ...(await auth()), Accept: 'application/vnd.api+json' },
    })
    const payload = (await response.json().catch(() => ({}))) as { data?: WorkDriveItem[] }
    if (!response.ok) throw new Error(`WorkDrive list failed (${response.status}).`)
    const page = payload.data ?? []
    items.push(...page)
    if (page.length < 50) break
  }
  return items
}

/** Up to `pages` x 200 records of a CRM module, only the requested fields. */
export async function fetchCrmModule(module: string, fields: string[], pages = 5): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = []
  for (let page = 1; page <= pages; page += 1) {
    const url = new URL(`${config.zoho.apiDomain}/crm/v2/${module}`)
    url.searchParams.set('fields', fields.join(','))
    url.searchParams.set('per_page', '200')
    url.searchParams.set('page', String(page))
    const response = await fetch(url, { headers: await auth() })
    if (response.status === 204) break
    const payload = (await response.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; info?: { more_records?: boolean }; code?: string; message?: string }
    if (!response.ok) throw new Error(`Zoho CRM ${module} read failed (${response.status}): ${payload.code ?? payload.message ?? 'unknown error'}`)
    rows.push(...(payload.data ?? []).map(({ id: _id, ...rest }) => rest))
    if (!payload.info?.more_records) break
  }
  return rows
}
