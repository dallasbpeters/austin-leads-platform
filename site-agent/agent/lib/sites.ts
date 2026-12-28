/**
 * The sites the agent looks after. Each one has its own repo, live URL, CMS,
 * rules and limits. No imports: tests load this file directly.
 *
 * Credentials are referenced by env var name only, so this file holds no secrets.
 */

export type SiteId = 'tsrp' | 'tandra' | 'justice' | 'portfolio'

export type BannedPattern = { pattern: RegExp; why: string }

export type Site = {
  id: SiteId
  name: string
  url: string
  repo: string
  baseBranch: string
  /** Env var holding a GitHub token with Contents, Pull requests and Issues read/write on `repo`. */
  githubTokenEnv: string
  /** Public repos get only public-safe text in their PRs and report issues. */
  publicRepo: boolean
  /**
   * The site's Sanity dataset. The agent reads it and saves UNPUBLISHED drafts with
   * the token in `writeTokenEnv` (an Editor token). A person publishes in Studio.
   */
  sanity?: { projectId: string; dataset: string; readTokenEnv: string; writeTokenEnv: string; studioUrl?: string }
  /** Repo files with rules the agent must read before changing code. */
  rulesFiles: string[]
  /** Hard rules, shown to the model and summarized in the report. */
  rules: string[]
  /** Text a PR may not add. Removing it is fine. */
  banned: BannedPattern[]
  /** Paths the agent may never change in this repo, on top of the shared list. */
  extraBlockedPaths: RegExp[]
  /** Draft PRs per run, and how many may wait for review before the agent stops opening more. */
  prsPerRun: number
  maxOpenPrs: number
}

export const TAX_CREDIT_SITE: SiteId = 'tsrp'

/** Read here, not from config.ts, so this file keeps no imports. */
const env = (name: string): string | undefined => process.env[name]?.trim() || undefined
const envInt = (name: string, fallback: number): number => {
  const n = Number(env(name))
  return Number.isInteger(n) && n >= 0 ? n : fallback
}

export const SITES: Site[] = [
  {
    id: 'tsrp',
    name: 'Texas Solar and Roofing Pros',
    // TSRP keeps its older single-site env overrides, so a staging setup can point elsewhere.
    url: env('SITE_URL') ?? 'https://www.texassolarandroofingpros.com',
    repo: env('GITHUB_REPO') ?? 'dallasbpeters/austin-leads-platform',
    baseBranch: env('GITHUB_BASE_BRANCH') ?? 'main',
    githubTokenEnv: 'GITHUB_TOKEN',
    publicRepo: true,
    sanity: {
      projectId: env('SANITY_PROJECT_ID') ?? 'xuhfhjna',
      dataset: env('SANITY_DATASET') ?? 'production',
      readTokenEnv: 'SANITY_API_READ_TOKEN',
      writeTokenEnv: 'SANITY_API_WRITE_TOKEN',
      studioUrl: env('SANITY_STUDIO_URL') ?? 'https://austin-leads-platform.sanity.studio',
    },
    rulesFiles: ['AGENTS.md', 'CLAUDE.md', 'DESIGN.md'],
    rules: [
      'There is no federal solar tax credit. It expired December 31, 2025. Never mention it.',
      'Austin Energy: $4,000 one-time rebate plus Value of Solar credits at 12.89¢/kWh. Not net metering.',
      'Voice: warm, plain, direct, like a trusted neighbor. Load the brand-voice skill before writing copy.',
      "Don't change the designed homepage in src/App.jsx beyond metadata or accessibility fixes.",
    ],
    banned: [],
    extraBlockedPaths: [],
    prsPerRun: 2,
    maxOpenPrs: envInt('SITE_AGENT_MAX_OPEN_PRS', 3),
  },
  {
    id: 'tandra',
    name: 'Tandra Peters Consulting',
    url: 'https://www.tandra.me',
    repo: 'dallasbpeters/tandra-peters-consulting',
    baseBranch: 'main',
    githubTokenEnv: 'GITHUB_TOKEN',
    publicRepo: true,
    sanity: {
      projectId: '7irm699i',
      dataset: 'production',
      readTokenEnv: 'SANITY_TANDRA_READ_TOKEN',
      writeTokenEnv: 'SANITY_TANDRA_WRITE_TOKEN',
      studioUrl: env('SANITY_TANDRA_STUDIO_URL'),
    },
    rulesFiles: ['AGENTS.md', 'DESIGN.md', '.impeccable.md', 'docs/tandra-site-review-and-marketing.md'],
    rules: [
      "Write site copy in Tandra's first person. Never refer to Tandra in the third person.",
      'The brand is spelled "Birdcreek", never "BirdCreek".',
      'Icons come from iconoir-react, never lucide.',
      'Sharp edges: no rounded buttons or inputs. The periwinkle color is only for the hero accent.',
      'Tone: quiet authority, not loud selling.',
      'Respect prefers-reduced-motion in any animation.',
      'Use pnpm, never npm, in any instructions or scripts.',
    ],
    banned: [
      { pattern: /BirdCreek/u, why: 'The brand is spelled "Birdcreek".' },
      { pattern: /from\s+['"]lucide/u, why: 'Icons come from iconoir-react, never lucide.' },
    ],
    extraBlockedPaths: [],
    prsPerRun: 1,
    maxOpenPrs: 2,
  },
  {
    id: 'justice',
    name: "Justice Peters's website",
    url: 'https://www.justice-peters.com',
    repo: 'dallasbpeters/justice-website',
    baseBranch: 'main',
    githubTokenEnv: 'GITHUB_TOKEN',
    publicRepo: false,
    sanity: {
      projectId: '7gfy8f7f',
      dataset: 'production',
      readTokenEnv: 'SANITY_JUSTICE_READ_TOKEN',
      writeTokenEnv: 'SANITY_JUSTICE_WRITE_TOKEN',
      studioUrl: env('SANITY_JUSTICE_STUDIO_URL'),
    },
    rulesFiles: ['AGENTS.md', 'CLAUDE.md'],
    rules: ['Code style: no var, no dangerouslySetInnerHTML, no eval.'],
    banned: [
      { pattern: /dangerouslySetInnerHTML/u, why: 'AGENTS.md forbids dangerouslySetInnerHTML.' },
      { pattern: /\beval\(/u, why: 'AGENTS.md forbids eval.' },
    ],
    extraBlockedPaths: [],
    prsPerRun: 1,
    maxOpenPrs: 2,
  },
  {
    id: 'portfolio',
    name: 'Dallas Peters portfolio (dallaspeters.com)',
    url: 'https://dallaspeters.com',
    repo: 'dallasbpeters/photo-portfolio',
    baseBranch: 'main',
    githubTokenEnv: 'GITHUB_TOKEN',
    publicRepo: false,
    rulesFiles: ['AGENTS.md', '.impeccable.md'],
    rules: [
      'One codebase serves three sites: addisonsphotos.com, cyansphotos.com and dallaspeters.com. Only review and change dallaspeters.com (site key "dallas-images"). Any change must not alter the other two sites.',
      'Content lives in its own Neon Postgres database, not a CMS. Never touch migrations or database code.',
      'New tests go in _tests/.',
      'A push to main auto-deploys dallaspeters.com, so keep every PR small and easy to review.',
      'Use pnpm, never npm.',
    ],
    banned: [],
    extraBlockedPaths: [/(^|\/)(db|database|drizzle)\//u, /(^|\/)schema\.(sql|ts|js)$/u],
    prsPerRun: 1,
    maxOpenPrs: 2,
  },
]

export const SITE_IDS = SITES.map((s) => s.id) as [SiteId, ...SiteId[]]

export function getSite(id: string): Site {
  const site = SITES.find((s) => s.id === id)
  if (!site) throw new Error(`Unknown site "${id}". Use one of: ${SITE_IDS.join(', ')}.`)
  return site
}

/** Same host, ignoring a leading www. */
export function sameSite(site: Site, url: URL): boolean {
  return url.hostname.replace(/^www\./u, '') === new URL(site.url).hostname.replace(/^www\./u, '')
}

/** Banned patterns that `after` contains more often than `before`. */
export function addedBannedPatterns(site: Site, before: string, after: string): string[] {
  const count = (text: string, pattern: RegExp) => text.match(new RegExp(pattern.source, `${pattern.flags.replace('g', '')}g`))?.length ?? 0
  return site.banned.filter(({ pattern }) => count(after, pattern) > count(before, pattern)).map(({ why }) => why)
}
