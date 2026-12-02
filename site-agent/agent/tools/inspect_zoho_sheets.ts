import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { profileRows } from '../lib/data-profile.ts'
import { fetchWorksheet, zohoConfigured } from '../lib/zoho.ts'

export default defineTool({
  description:
    'Profile the Zoho Sheet workbooks the business runs on (solar quotes, Christmas lights invoices) to find workflow problems: columns nobody fills in, duplicate quote or invoice numbers, the same customer entered twice, status values that never move, and volume by month. Returns aggregates only; personal fields are reported as fill rates, never values.',
  inputSchema: z.object({}),
  label: { start: () => 'Profile Zoho Sheet workflows' },
  async execute() {
    if (!zohoConfigured()) return { configured: false, note: 'Zoho credentials are not set on the agent project.' }
    const results = []
    for (const sheet of config.zoho.sheets) {
      if (!sheet.resourceId) {
        results.push({ sheet: sheet.label, configured: false })
        continue
      }
      try {
        const rows = await fetchWorksheet(sheet.resourceId, sheet.worksheet)
        results.push({ sheet: sheet.label, worksheet: sheet.worksheet, ...profileRows(rows) })
      } catch (error) {
        results.push({ sheet: sheet.label, worksheet: sheet.worksheet, error: (error as Error).message })
      }
    }
    return { configured: true, sheets: results }
  },
})
