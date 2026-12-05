import createBundleAnalyzerPlugin from '@next/bundle-analyzer'
import createVercelToolbarPlugin from '@vercel/toolbar/plugins/next'

import { GUIDE_REDIRECTS } from './src/lib/platform/guide-redirects.js'

const PROJECT_ROOT = import.meta.dirname

const sanityProjectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || 'xuhfhjna'
const sanityDataset = process.env.NEXT_PUBLIC_SANITY_DATASET || 'production'
const sanityApiVersion = process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2025-10-21'
const posthogAssetHost = process.env.POSTHOG_HOST?.trim().replace('.i.posthog.com', '-assets.i.posthog.com')

const withPathWildcard = (destination) => {
  if (!destination) {
    return destination
  }
  if (destination.includes(':path*')) {
    return destination
  }
  const normalized = destination.endsWith('/') ? destination.slice(0, -1) : destination
  return `${normalized}/:path*`
}

const asExactHostPattern = (host) => {
  const escaped = String(host).replaceAll(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  return `^${escaped}$`
}

const getSanityRedirects = async () => {
  const query = `*[_type == "redirectRule"]{
    "source": coalesce(source, domain),
    "destination": coalesce(destination, target),
    permanent,
    statusCode
  }`
  const url = new URL(
    `https://${sanityProjectId}.api.sanity.io/v${sanityApiVersion}/data/query/${sanityDataset}`,
  )
  url.searchParams.set('query', query)

  const token = process.env.SANITY_API_READ_TOKEN || process.env.SANITY_API_WRITE_TOKEN
  const response = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  })

  if (!response.ok) {
    return []
  }

  const payload = await response.json()
  const rules = Array.isArray(payload?.result) ? payload.result : []

  return rules
    .filter((rule) => rule?.source && rule?.destination)
    .map((rule) => {
      const statusCode = Number(rule.statusCode)
      const permanent =
        typeof rule.permanent === 'boolean' ? rule.permanent : statusCode === 301 || statusCode === 308

      return {
        source: '/:path*',
        has: [{ type: 'host', value: asExactHostPattern(rule.source) }],
        destination: withPathWildcard(rule.destination),
        permanent,
      }
    })
}

// Both pnpm layouts: isolated (.pnpm store, what Vercel used) and hoisted (.npmrc).
const PDFKIT_DIRS = ['./node_modules/.pnpm/pdfkit@*/node_modules/pdfkit', './node_modules/pdfkit']
const PDFKIT_RUNTIME_FILES = PDFKIT_DIRS.flatMap((dir) => [
  `${dir}/js/standard-fonts/**`,
  `${dir}/js/data/**`,
  `${dir}/lib/**`,
])

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: PROJECT_ROOT,
  turbopack: {
    root: PROJECT_ROOT,
  },
  /* The embedded Studio at /studio runs in the browser, where Next.js only
   * inlines NEXT_PUBLIC_* vars. Inline the Agent schema id (not a secret). */
  env: {
    SANITY_STUDIO_AGENT_SCHEMA_ID:
      process.env.SANITY_STUDIO_AGENT_SCHEMA_ID || process.env.SANITY_AGENT_SCHEMA_ID || '',
  },
  experimental: {
    /* Rewrites `import { X } from 'pkg'` to the deep path, so barrel files do
     * not drag their whole package into the bundle. */
    optimizePackageImports: ['iconoir-react', 'lucide-react', '@sanity/icons'],
    /* Needed with two root layouts; see src/app/global-not-found.jsx. */
    globalNotFound: true,
  },
  // Keep @react-pdf/renderer out of the server bundle — its font/glyph data
  // files break when webpack tries to bundle them (quote PDF routes 500).
  serverExternalPackages: ['@react-pdf/renderer'],
  // Brand assets read from disk by the quote PDF renderer must be traced
  // into the serverless bundle on Vercel.
  // pdfkit (under @react-pdf) loads its fonts and helpers through package
  // "imports" such as require('#standard-fonts/Helvetica'), which the tracer
  // can't follow. Without these files the PDF routes fail on Vercel with
  // "Cannot find module .../pdfkit/js/standard-fonts/Helvetica.cjs".
  // Guarded by src/__tests__/pdf-route-tracing.test.js and scripts/check-pdf-trace.mjs.
  outputFileTracingIncludes: {
    '/api/quotes/**': [
      './public/images/quote-assets/**',
      './public/images/tx-solar-logo.png',
      ...PDFKIT_RUNTIME_FILES,
    ],
    '/api/christmas/invoices/**': PDFKIT_RUNTIME_FILES,
  },
  transpilePackages: ['sanity', 'next-sanity', '@sanity/ui', '@sanity/icons'],
  images: {
    qualities: [100, 95, 90, 82, 75, 70, 68],
    // Ensure repeat visits reuse optimized images (improves Lighthouse cache TTL scoring).
    // 30 days is a good balance between freshness and performance.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'photos.unsplash.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'm.bbb.org',
        port: '',
      },
      // Google reviewer avatars from the Business Profile review sync.
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'randomuser.me',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'unsplash.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'unicorn.studio',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'assets.unicorn.studio',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'www.nabcep.org',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'framerusercontent.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'grainygradients.vercel.app',
        port: '',
      },
    ],
  },
  webpack: (config, { dev }) => {
    if (!dev && process.env.VERCEL === '1') {
      // Vercel is restoring a webpack cache state that crashes inside WasmHash
      // during production builds. Keep local caching intact and bypass it only
      // for the remote production builder.
      config.cache = false
    }

    return config
  },
  /*
   * Public page URLs have three bodies chosen from the `Accept` header (the
   * designed page, Markdown, lightweight HTML — see `src/proxy.js`). Shared
   * caches must key on it. Route handlers set `Vary` themselves; this covers
   * the designed pages when self-hosted. On Vercel the page's own `Vary` wins
   * over this rule, so `src/lib/platform/vary-accept.js` adds `Accept` where
   * Next writes it. Files, `/_next`, `/api` and `/ingest` are left alone.
   */
  headers() {
    return [
      {
        source: '/((?!api/|_next/|ingest/|.*\\..*).*)',
        headers: [{ key: 'Vary', value: 'Accept' }],
      },
    ]
  },
  rewrites() {
    return [
      // `/_site/:site/…` (Sanity Presentation) is rewritten by `src/proxy.js`
      // straight to the tenant route, so it needs no rule here.
      // Proxy PostHog static assets (recorder, surveys, etc.) through the app domain
      // so content blockers can't identify and block the analytics scripts.
      {
        source: '/ingest/static/:path*',
        destination: 'https://us-assets.i.posthog.com/static/:path*',
      },
      // Proxy PostHog ingestion and session-replay traffic through the app domain.
      ...(posthogAssetHost
        ? [{ source: '/ingest/array/:path*', destination: `${posthogAssetHost}/array/:path*` }]
        : []),
      {
        source: '/ingest/:path*',
        destination: 'https://us.i.posthog.com/:path*',
      },
    ]
  },
  async redirects() {
    const guideRedirects = GUIDE_REDIRECTS.map(({ from, to }) => ({
      source: from,
      destination: to,
      permanent: true,
    }))

    try {
      const redirectRules = await getSanityRedirects()

      // CORS preflight (OPTIONS) must NOT be redirected — the browser rejects
      // redirects on preflight responses. Without this guard, a domain-level
      // redirect (e.g. apex → www) returns a 308 instead of CORS headers,
      // and the browser blocks the real request.
      for (const rule of redirectRules) {
        if (!rule.missing) {
          rule.missing = []
        }
        rule.missing.push({ type: 'header', key: 'access-control-request-method' })
      }

      return [...guideRedirects, ...redirectRules]
    } catch {
      return guideRedirects
    }
  },
}

const withToolbar = createVercelToolbarPlugin({
  enableInProduction: true,
})

/*
 * Opt-in, so ordinary builds are unaffected: `pnpm analyze` sets ANALYZE=true.
 * Wrapped outermost so it sees the config after the toolbar plugin has applied
 * its own webpack changes, and note this is a webpack-based plugin -- the
 * analyze script has to keep the `--webpack` flag or it produces nothing.
 */
const withBundleAnalyzer = createBundleAnalyzerPlugin({
  enabled: process.env.ANALYZE === 'true',
})

export default withBundleAnalyzer(withToolbar(nextConfig))
