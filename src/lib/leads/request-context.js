/** The Christmas lights site keeps Jobber's own request forms; only the solar and roofing site uses the site's form. */
export const usesJobberEmbed = (siteSlug) => siteSlug === 'txchristmaslights'

/**
 * Lead context for the service request form, as the other lead forms build it.
 * @param {object | null} site The site from Sanity.
 * @param {object} options Where the form sits.
 * @param {string} options.pagePath The page path.
 * @param {string} [options.pageTitle] The page title.
 * @param {string} options.sourceSection Which section or page the form is in.
 * @returns {object} The context ServiceRequestForm sends with the lead.
 */
export const buildRequestFormContext = (site, { pagePath, pageTitle = '', sourceSection }) => ({
  sourceType: 'service-request',
  sourceSection,
  serviceInterest: 'not-sure',
  siteSlug: site?.slug || 'texas-solar-and-roofing-pros',
  siteName: site?.name || 'Texas Solar and Roofing Pros',
  sourceDomain: site?.primaryDomain || 'texassolarandroofingpros.com',
  pagePath,
  pageTitle,
})
