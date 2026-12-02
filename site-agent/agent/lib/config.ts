/**
 * Runtime settings, read from the Vercel project's environment.
 * Every value has a safe default except the credentials, which tools check
 * for and report as "not configured" instead of throwing.
 */

const env = (name: string): string | undefined => {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

export const config = {
  siteUrl: env('SITE_URL') ?? 'https://www.texassolarandroofingpros.com',

  github: {
    token: env('GITHUB_TOKEN'),
    repo: env('GITHUB_REPO') ?? 'dallasbpeters/austin-leads-platform',
    baseBranch: env('GITHUB_BASE_BRANCH') ?? 'main',
    reviewer: env('GITHUB_REVIEWER') ?? 'dallasbpeters',
    /** Label on every PR the agent opens. Also how it finds its own past work. */
    prLabel: 'site-agent',
    reportLabel: 'site-agent-report',
    /** The agent stops opening PRs while this many of its PRs are still open. */
    maxOpenPrs: Number(env('SITE_AGENT_MAX_OPEN_PRS') ?? 3),
  },

  sanity: {
    projectId: env('SANITY_PROJECT_ID') ?? 'xuhfhjna',
    dataset: env('SANITY_DATASET') ?? 'production',
    apiVersion: env('SANITY_API_VERSION') ?? '2025-10-21',
    readToken: env('SANITY_API_READ_TOKEN'),
    writeToken: env('SANITY_API_WRITE_TOKEN'),
    studioUrl: env('SANITY_STUDIO_URL') ?? 'https://austin-leads-platform.sanity.studio',
    contextMcpUrl: env('SANITY_CONTEXT_MCP_URL'),
    contextToken: env('SANITY_CONTEXT_ORG_TOKEN'),
  },

  pagespeedKey: env('PAGESPEED_API_KEY') ?? env('GOOGLE_PAGESPEED_API_KEY'),

  /** Report emails go out through Resend, the same account the site uses for lead emails. */
  email: {
    resendKey: env('RESEND_API_KEY'),
    from: env('REPORT_EMAIL_FROM') ?? env('RESEND_FROM_EMAIL'),
    fromName: env('REPORT_EMAIL_FROM_NAME') ?? 'TSRP Site Agent',
    to: env('REPORT_EMAIL_TO')?.split(',').map((a) => a.trim()).filter(Boolean) ?? [],
  },

  /** Zoho, read-only. Same self-client credentials and resource ids the site uses. */
  zoho: {
    clientId: env('ZOHO_CLIENT_ID'),
    clientSecret: env('ZOHO_CLIENT_SECRET'),
    refreshToken: env('ZOHO_REFRESH_TOKEN'),
    accountsUrl: (env('ZOHO_ACCOUNTS_URL') ?? 'https://accounts.zoho.com').replace(/\/$/u, ''),
    apiDomain: (env('ZOHO_API_DOMAIN') ?? 'https://www.zohoapis.com').replace(/\/$/u, ''),
    sheetApiUrl: (env('ZOHO_SHEET_API_URL') ?? 'https://sheet.zoho.com').replace(/\/$/u, ''),
    workdriveApiUrl: (env('ZOHO_WORKDRIVE_API_URL') ?? 'https://www.zohoapis.com/workdrive').replace(/\/$/u, ''),
    workdriveParentFolderId: env('ZOHO_WORKDRIVE_PARENT_FOLDER_ID'),
    sheets: [
      { label: 'Solar quotes', resourceId: env('ZOHO_SHEET_RESOURCE_ID'), worksheet: env('ZOHO_SHEET_WORKSHEET_NAME') ?? 'Quotes' },
      {
        label: 'Christmas invoices',
        resourceId: env('CHRISTMAS_SHEET_RESOURCE_ID') ?? env('ZOHO_SHEET_RESOURCE_ID'),
        worksheet: env('CHRISTMAS_SHEET_WORKSHEET_NAME') ?? 'Christmas Invoices',
      },
    ],
  },

  almanac: {
    url: env('ALMANAC_TASKS_URL'),
    token: env('ALMANAC_TASKS_TOKEN'),
  },
}

export const USER_AGENT = 'TSRP-SiteAgent/1.0 (+https://www.texassolarandroofingpros.com)'
