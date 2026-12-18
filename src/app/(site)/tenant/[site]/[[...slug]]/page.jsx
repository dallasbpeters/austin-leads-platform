import JobberConversion from '@/components/jobber-conversion'
import { buildMetadataForSite, renderSitePage } from '@/lib/platform/site-page'

/** Rendered on first visit, then cached. */
export const generateStaticParams = async () => []

export const generateMetadata = async ({ params }) => {
  const { site, slug = [] } = await params
  return buildMetadataForSite(site, slug)
}

const PublicCatchAllPage = async ({ params }) => {
  const { site, slug = [] } = await params
  const page = await renderSitePage(site, slug)
  // The thank-you page's content lives in Sanity; the Google Ads conversion for Jobber forms rides along.
  if (slug.join('/') === 'thank-you') {
    return (
      <>
        {page}
        <JobberConversion />
      </>
    )
  }
  return page
}

export default PublicCatchAllPage
