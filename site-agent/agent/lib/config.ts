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

  almanac: {
    url: env('ALMANAC_TASKS_URL'),
    token: env('ALMANAC_TASKS_TOKEN'),
  },
}

export const USER_AGENT = 'TSRP-SiteAgent/1.0 (+https://www.texassolarandroofingpros.com)'
