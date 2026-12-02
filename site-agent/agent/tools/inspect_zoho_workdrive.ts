import { defineTool } from 'eve/tools'
import { z } from 'zod'

import { config } from '../lib/config.ts'
import { nearDuplicateNames } from '../lib/data-profile.ts'
import { listWorkDrive, zohoConfigured } from '../lib/zoho.ts'

export default defineTool({
  description:
    "Profile the Zoho WorkDrive customer folders (one folder per customer, with Quotes and Invoices inside) to find filing problems: customers filed twice under slightly different names, empty folders, missing Quotes/Invoices subfolders, and file types. Returns counts only, never customer names.",
  inputSchema: z.object({ sampleFolders: z.number().int().min(5).max(60).default(30).describe('How many customer folders to open for the subfolder check.') }),
  label: { start: () => 'Profile Zoho WorkDrive filing' },
  async execute({ sampleFolders }) {
    if (!zohoConfigured() || !config.zoho.workdriveParentFolderId) {
      return { configured: false, note: 'Set the Zoho credentials and ZOHO_WORKDRIVE_PARENT_FOLDER_ID on the agent project.' }
    }
    const top = await listWorkDrive(config.zoho.workdriveParentFolderId)
    const folders = top.filter((i) => i.attributes.is_folder || i.attributes.type === 'folder')
    const looseFiles = top.length - folders.length

    const recent = [...folders].sort((a, b) => (b.attributes.modified_time_in_millisecond ?? 0) - (a.attributes.modified_time_in_millisecond ?? 0)).slice(0, sampleFolders)
    let empty = 0
    let withQuotes = 0
    let withInvoices = 0
    let filesOutsideSubfolders = 0
    const extensions: Record<string, number> = {}
    for (const folder of recent) {
      const children = await listWorkDrive(folder.id, 200)
      if (children.length === 0) empty += 1
      const names = children.filter((c) => c.attributes.is_folder || c.attributes.type === 'folder').map((c) => c.attributes.name.toLowerCase())
      if (names.some((n) => n.includes('quote'))) withQuotes += 1
      if (names.some((n) => n.includes('invoice'))) withInvoices += 1
      for (const child of children) {
        if (child.attributes.is_folder || child.attributes.type === 'folder') continue
        filesOutsideSubfolders += 1
        const ext = (child.attributes.extn ?? child.attributes.name.split('.').pop() ?? '?').toLowerCase()
        extensions[ext] = (extensions[ext] ?? 0) + 1
      }
    }

    return {
      configured: true,
      customerFolders: folders.length,
      looseFilesInParent: looseFiles,
      nearDuplicateCustomerFolders: nearDuplicateNames(folders.map((f) => f.attributes.name)),
      sampled: recent.length,
      inSample: { empty, withQuotesFolder: withQuotes, withInvoicesFolder: withInvoices, filesNotInASubfolder: filesOutsideSubfolders, fileTypes: extensions },
    }
  },
})
