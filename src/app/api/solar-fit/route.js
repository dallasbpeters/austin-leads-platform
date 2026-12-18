import { after, NextResponse } from 'next/server'

import { sendEstimateToJobber } from '@/lib/jobber/estimate'
import { createLeadSubmission, ensureLeadSubmissionsTable, hasLeadDatabase } from '@/lib/leads/db'
import { createDraftQuoteFromEstimate, estimateToQuoteInputs } from '@/lib/quotes/from-estimate'
import { isInTexas, placeLocation, roofAt } from '@/lib/solar-fit/google'
import { computeWithRoof, resolveModel, roofExtras } from '@/lib/solar-fit/model'
import { appendSolarFitRow, sendSolarFitEmails } from '@/lib/solar-fit/notify'
import { sanityServerClient } from '@/sanity/client'

/*
 * Receives the "See if solar is right for you" form. The browser sends only the
 * answers and contact details; the formula is loaded from Sanity here and run
 * again, so the saved numbers cannot be edited in the browser and always match
 * the published model.
 */

const SECTION_QUERY = `*[_id == $pageId][0]{
  title,
  "siteName": site->name,
  "siteSlug": site->slug.current,
  "sourceDomain": site->primaryDomain,
  "section": sections[_key == $sectionKey][0]{
    fitInputs[]{ key, label, kind, defaultValue, min, max, step, prefix, suffix, hideWhenRoofFound, showWhen, options[]{ label, value } },
    fitConstants[]{ key, label, value },
    fitOutputs[]{ key, label, formula, format, decimals, detail, highlight },
    qualifyFormula,
    qualifiedMessage,
    notQualifiedMessage
  }
}`

// The draft quote's roof picture loads the Solar aerial and runs after the response.
export const maxDuration = 60

const clean = (value, max = 300) =>
  String(value ?? '')
    .trim()
    .slice(0, max)

const fail = (message, status = 400) => NextResponse.json({ error: message }, { status })

export async function POST(request) {
  const payload = await request.json().catch(() => null)
  if (!payload) {
    return fail('Invalid request body.')
  }

  const lead = {
    fullName: clean(payload.fullName, 120),
    email: clean(payload.email, 200).toLowerCase(),
    phone: clean(payload.phone, 40),
    address: clean(payload.address, 200),
  }

  if (!lead.fullName) {
    return fail('Please enter your name.')
  }
  if (!lead.email.includes('@')) {
    return fail('Please enter a valid email address.')
  }
  if (payload.consent !== true) {
    return fail('Please agree to be contacted so we can send your estimate.')
  }
  // Bots fill every field; people never see this one. A filled trap used to drop
  // the request, but browser autofill filled it for real visitors and their
  // estimates vanished. Now the lead is still saved, marked as a possible bot,
  // and only the emails, sheet row and draft quote are skipped.
  const trapValue = clean(payload.trap)
  const possibleBot = Boolean(trapValue)
  if (possibleBot) {
    console.warn('[solar-fit] bot trap filled; saving the lead marked as a possible bot', {
      pagePath: clean(payload.pagePath, 200),
      trapLength: trapValue.length,
    })
  }

  const pageId = clean(payload.pageId, 120)
  const sectionKey = clean(payload.sectionKey, 120)
  const page =
    pageId && sectionKey && sanityServerClient
      ? await sanityServerClient.fetch(SECTION_QUERY, { pageId, sectionKey }).catch(() => null)
      : null

  // The roof is looked up again here (cached), so the panel numbers can't be edited in the browser.
  let roof = null
  const placeId = clean(payload.placeId, 300)
  if (placeId) {
    try {
      const place = await placeLocation(placeId)
      lead.address = place.address || lead.address
      if (Number.isFinite(place.lat) && isInTexas(place.lat, place.lng)) {
        roof = await roofAt(place.lat, place.lng)
      }
    } catch (error) {
      console.warn('[solar-fit] roof lookup on submit failed', error)
    }
  }
  const model = resolveModel(page?.section)
  // The panel count comes from the formula ("Panels wanted"), or the count the visitor
  // chose on the map, the same as on the page. computeWithRoof keeps it within the roof.
  const { result, panelCount } = computeWithRoof(model, payload.answers || {}, roof, payload.panelCount)
  const extras = roofExtras(roof, panelCount)
  lead.roofSummary = roof
    ? `${extras.roofPanels} panels, ${extras.roofSystemKw.toFixed(1)} kW, about ${Math.round(extras.roofYearlyKwh).toLocaleString('en-US')} kWh a year`
    : ''
  const siteName = page?.siteName || 'Texas Solar and Roofing Pros'
  const pagePath = clean(payload.pagePath, 200) || '/solar-costs'

  let leadId = null
  if (hasLeadDatabase()) {
    await ensureLeadSubmissionsTable()
    const submission = await createLeadSubmission({
      ...lead,
      notes: lead.address ? `Address: ${lead.address}` : '',
      sourceType: 'solar-fit',
      sourceSection: 'solar-fit-form',
      serviceInterest: 'solar',
      siteSlug: page?.siteSlug || 'texas-solar-and-roofing-pros',
      siteName,
      sourceDomain: page?.sourceDomain || 'texassolarandroofingpros.com',
      pagePath,
      pageTitle: page?.title || '',
      metadata: {
        answers: result.values,
        results: Object.fromEntries(result.outputs.map((output) => [output.key, output.value])),
        qualifies: result.qualifies,
        roof: roof ? { placeId, ...extras } : null,
        ...(possibleBot ? { possibleBot: true } : {}),
      },
    })
    leadId = submission.id
  }

  if (possibleBot) {
    console.info('Solar fit request saved as a possible bot.', { leadId })
    return NextResponse.json({ ok: true, qualifies: result.qualifies })
  }

  const [email, sheet] = await Promise.all([
    sendSolarFitEmails({ lead, model, result, siteName }).catch((error) => ({
      team: 'failed',
      homeowner: 'failed',
      reason: error instanceof Error ? error.message : String(error),
    })),
    appendSolarFitRow({ lead, model, result, pagePath }),
  ])

  console.info('Solar fit request handled.', { leadId, email, sheet, qualifies: result.qualifies })

  // Save the estimate as a local draft and send it to Jobber independently.
  // Both happen after the response so neither slows down the visitor.
  after(async () => {
    const estimate = {
      lead,
      model,
      answers: result.values,
      results: Object.fromEntries(result.outputs.map((output) => [output.key, output.value])),
      roof: extras,
      fullRoof: roof,
      panelCount,
      leadId,
    }
    const jobberInputs = estimateToQuoteInputs(estimate)
    const [quote, jobber] = await Promise.all([
      createDraftQuoteFromEstimate(estimate),
      jobberInputs.panelQuantity > 0 && jobberInputs.panelWatts > 0 && jobberInputs.systemPrice > 0
        ? sendEstimateToJobber({ inputs: jobberInputs, leadId })
        : Promise.resolve({ status: 'skipped', reason: 'The estimate has no panel count or price.' }),
    ])
    const { inputs: _inputs, ...quoteSummary } = quote
    console.info('Solar fit draft quote.', { leadId, ...quoteSummary })
    console.info('Solar fit Jobber quote.', { leadId, ...jobber })
  })

  return NextResponse.json({ ok: true, qualifies: result.qualifies })
}
