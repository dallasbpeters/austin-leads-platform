import Link from 'next/link'

import Footer from '@/components/footer'
import HailWeatherLookup from '@/components/hail-weather-lookup'
import Header from '@/components/header'
import LeadCaptureForm from '@/components/lead-capture-form'
import { Card, CardContent } from '@/components/ui/card'
import { resolveNavigationForSite, resolveSiteBySlug } from '@/lib/platform/content'
import { resolveHeaderMessage } from '@/lib/platform/header-message'
import { buildMetadataForSite } from '@/lib/platform/site-page'

const FALLBACK_METADATA = {
  title: 'Hail Map | Texas Solar and Roofing Pros',
  description:
    'Search recent hail activity near your property and request a roof + claim review from a local team.',
}

/**
 * Reads the Sanity `hail-map` page so the title, description, canonical and share tags match
 * the other public pages. Falls back to the copy above when no Sanity page is found.
 * @returns {Promise<import('next').Metadata>}
 */
export const generateMetadata = async ({ params }) => {
  const { site } = await params
  const metadata = await buildMetadataForSite(site, ['hail-map'])
  return metadata?.alternates ? metadata : FALLBACK_METADATA
}

const HailMapPage = async ({ params }) => {
  const { site: siteSlug } = await params
  const site = await resolveSiteBySlug(siteSlug)
  const navigation = resolveNavigationForSite(site)
  const leadContext = {
    sourceType: 'cross-lead',
    sourceSection: 'hail-map-cta-banner',
    serviceInterest: 'hail-damage',
    siteSlug: site?.slug || 'texas-solar-and-roofing-pros',
    siteName: site?.name || 'Texas Solar and Roofing Pros',
    sourceDomain: site?.primaryDomain || 'texassolarandroofingpros.com',
    pagePath: '/hail-map',
    pageTitle: 'Hail map + roof review',
    jobberRequestFormUrl: site?.jobber?.requestFormUrl || '',
    metadata: {
      entryPoint: 'hail-map-page',
    },
  }

  const hailSection = {
    title: 'Interactive hail map',
    body: 'Search your address or ZIP to review recent hail and storm signals, then request a roof review.',
  }

  return (
    <main className="bg-background min-h-screen">
      <Header navigation={navigation} message={resolveHeaderMessage(site)} />

      <section className="border-border/60 border-b bg-[linear-gradient(180deg,rgba(17,30,41,0.98),rgba(17,30,41,0.94))] pt-40">
        <div className="page-content py-7">
          <Link
            href="/hail-damage"
            className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-white/62 uppercase transition-colors hover:text-white"
          >
            Back to hail damage page
          </Link>
          <h1 className="text-3xl tracking-normal text-white md:text-4xl">Hail map + roof review</h1>
          <p className="mt-2 max-w-3xl text-[1rem] leading-7 text-white/76">
            Check storm evidence first, then share your details to get guidance on roof condition, claims, and
            next steps.
          </p>
        </div>
      </section>

      <section className="bg-gradient">
        <div className="page-content py-10">
          <HailWeatherLookup section={hailSection} />
        </div>
      </section>

      <section className="bg-[linear-gradient(135deg,oklch(from_var(--color-secondary)_15%_calc(c_*_0.56)_h),oklch(from_var(--color-secondary)_12%_calc(c_*_0.46)_h))] py-20 text-white">
        {/* The Jobber form runs long, so the copy sticks beside it instead of centering against it. */}
        <div className="page-content grid items-start gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-4 lg:sticky lg:top-40">
            <p className="text-sm tracking-[0.22em] text-white/58 uppercase">Roofing consultation</p>
            <h2 className="max-w-3xl text-3xl tracking-normal md:text-4xl">Request a hail damage review</h2>
            <p className="max-w-2xl text-[1rem] leading-8 text-white/78">
              If storm evidence and roof symptoms line up, we can help you plan inspection timing, claim
              questions, and next steps.
            </p>
          </div>

          <Card className="w-full max-w-md gap-0 justify-self-center border-white/12 bg-white/6 text-white backdrop-blur lg:justify-self-end">
            <CardContent>
              <LeadCaptureForm
                context={leadContext}
                compact
                buttonLabel="Request a roof review"
                className="grid gap-4"
                inputClassName="border-b px-3 py-2 text-white placeholder:text-white/48"
                labelClassName="text-white/70"
                checkboxClassName="accent-white"
                messageClassName="text-left"
              />
            </CardContent>
          </Card>
        </div>
      </section>
      <Footer />
    </main>
  )
}

export default HailMapPage
