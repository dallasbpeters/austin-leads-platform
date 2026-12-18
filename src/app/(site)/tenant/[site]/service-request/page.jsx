import { notFound } from 'next/navigation'

import Footer from '@/components/footer'
import Header from '@/components/header'
import JobberWorkRequestEmbed from '@/components/jobber-work-request-embed'
import ServiceRequestForm from '@/components/service-request-form'
import { buildRequestFormContext, usesJobberEmbed } from '@/lib/leads/request-context'
import { resolveNavigationForSite, resolveSiteBySlug } from '@/lib/platform/content'
import { resolveHeaderMessage } from '@/lib/platform/header-message'
import { buildMetadataForSite, renderSanityPageIfAny } from '@/lib/platform/site-page'

/** @returns {Promise<import('next').Metadata>} Metadata for the service request page. */
export const generateMetadata = async ({ params }) => {
  const { site } = await params
  return buildMetadataForSite(site, ['service-request'])
}

const ServiceRequestPage = async ({ params }) => {
  const { site: siteSlug } = await params
  // A "service-request" page made in Studio (hero, Jobber section, FAQ…) wins over the plain form below.
  const sanityPage = await renderSanityPageIfAny(siteSlug, ['service-request'])
  if (sanityPage) {
    return sanityPage
  }

  const site = await resolveSiteBySlug(siteSlug).catch(() => null)
  if (!site) {
    notFound()
  }
  const navigation = resolveNavigationForSite(site)

  return (
    <>
      <Header navigation={navigation} message={resolveHeaderMessage(site)} />
      <main className="mx-auto w-full max-w-4xl px-4 pt-36">
        {/* The request form has no heading of its own, so the page needs one to be navigable. */}
        <h1 className="text-size-500">Request service</h1>
        {usesJobberEmbed(site.slug) ? (
          <JobberWorkRequestEmbed requestFormUrl={site.jobber?.requestFormUrl} />
        ) : (
          <ServiceRequestForm
            context={buildRequestFormContext(site, {
              pagePath: '/service-request',
              pageTitle: 'Request service',
              sourceSection: 'service-request-page',
            })}
          />
        )}
      </main>
      <Footer />
    </>
  )
}

export default ServiceRequestPage
