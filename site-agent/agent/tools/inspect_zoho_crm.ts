import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { profileRows } from '../lib/data-profile.ts'
import { fetchCrmModule, zohoConfigured } from '../lib/zoho.ts'

const MODULES = {
  Contacts: ['Full_Name', 'Email', 'Phone', 'Mobile', 'Mailing_Street', 'Mailing_City', 'Lead_Source', 'Created_Time', 'Modified_Time'],
  Leads: ['Full_Name', 'Email', 'Phone', 'Lead_Source', 'Lead_Status', 'Created_Time', 'Modified_Time'],
  Deals: ['Deal_Name', 'Stage', 'Lead_Source', 'Closing_Date', 'Created_Time', 'Modified_Time'],
} as const

export default defineTool({
  description:
    'Profile Zoho CRM (Contacts, Leads, Deals) to find workflow problems: duplicate people, missing lead sources, leads stuck in one status, deals that never close, and volume by month. Returns aggregates only. If the Zoho token lacks CRM access, it says so; that is itself a finding.',
  inputSchema: z.object({ modules: z.array(z.enum(['Contacts', 'Leads', 'Deals'])).default(['Contacts', 'Leads', 'Deals']) }),
  label: { start: () => 'Profile Zoho CRM' },
  async execute({ modules }) {
    if (!zohoConfigured()) return { configured: false, note: 'Zoho credentials are not set on the agent project.' }
    const results: Record<string, unknown> = {}
    for (const module of modules) {
      try {
        results[module] = profileRows(await fetchCrmModule(module, [...MODULES[module]]))
      } catch (error) {
        results[module] = { error: (error as Error).message }
      }
    }
    return { configured: true, note: 'Up to 1,000 most recent records per module.', modules: results }
  },
})
