import JobberWorkRequestEmbed from '@/components/jobber-work-request-embed'
import ServiceRequestForm from '@/components/service-request-form'
import { buildRequestFormContext, usesJobberEmbed } from '@/lib/leads/request-context'
import { cleanRuntimeHref, cleanRuntimeString } from '@/lib/sanity/stega'

/*
 * The request form as a page section (Studio: "Jobber Request Form"), so a
 * request lands in Jobber as a Request with no copying. The solar and roofing
 * site uses its own form (service-request-form.jsx), which makes the Request
 * through Jobber's API and can count the Google Ads conversion. The Christmas
 * lights site keeps Jobber's embed: the section's own link when set, else the
 * one in Site settings → Jobber.
 */
export const JobberRequestSection = ({ page, pathname, section, site, sectionId }) => {
  const requestFormUrl = cleanRuntimeHref(section?.jobberShareUrl) || site?.jobber?.requestFormUrl || null
  const title = cleanRuntimeString(section?.title)

  return (
    <section id={sectionId} className="jobber-request">
      <div className="jobber-request__inner">
        {section?.eyebrow || title || section?.description ? (
          <header className="jobber-request__head">
            {section.eyebrow ? <p className="jobber-request__eyebrow">{section.eyebrow}</p> : null}
            {title ? <h2 className="jobber-request__title">{title}</h2> : null}
            {section.description ? <p className="jobber-request__body">{section.description}</p> : null}
          </header>
        ) : null}
        {usesJobberEmbed(site?.slug) ? (
          <JobberWorkRequestEmbed requestFormUrl={requestFormUrl} className="jobber-request__form" />
        ) : (
          <ServiceRequestForm
            context={buildRequestFormContext(site, {
              pagePath: pathname || '/',
              pageTitle: cleanRuntimeString(page?.title),
              sourceSection: 'jobber-request-section',
            })}
          />
        )}
      </div>
    </section>
  )
}

export default JobberRequestSection
