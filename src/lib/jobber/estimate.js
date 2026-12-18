import { hasJobberCredentials } from './auth.js'
import { assertNoJobberUserErrors, executeJobberQuery } from './client.js'
import { getJobberConnection, isJobberConnected } from './db.js'
import { findOrCreateJobberClient } from './sync.js'

/*
 * Sends a "See if solar is right for you" estimate to Jobber as a Client +
 * draft Quote (Jobber's word for an estimate), so the team can finish and
 * send it from Jobber.
 *
 * A Jobber Quote belongs to a client's property (the house), so the steps are:
 *   1. Find the client by email, or make one.
 *   2. Use the client's property at this address, or make one.
 *   3. Make the Quote with the estimate's line items.
 *
 * The quoteCreate, propertyCreate and clientProperties shapes were checked
 * against the live schema (API version 2026-05-12) on 2026-12-04, using
 * introspection (a read-only query of the schema). Not yet run end to end:
 * look for the log line "Solar fit Jobber quote." in the solar-fit route.
 */

const CLIENT_PROPERTIES_QUERY = `
  query ClientProperties($clientId: EncodedId!) {
    client(id: $clientId) {
      clientProperties(first: 20) {
        nodes {
          id
          address { street1 postalCode }
        }
      }
    }
  }
`

const CREATE_PROPERTY_MUTATION = `
  mutation CreateProperty($clientId: EncodedId!, $input: PropertyCreateInput!) {
    propertyCreate(clientId: $clientId, input: $input) {
      properties { id }
      userErrors { message path }
    }
  }
`

const CREATE_QUOTE_MUTATION = `
  mutation CreateQuote($attributes: QuoteCreateAttributes!) {
    quoteCreate(attributes: $attributes) {
      quote { id quoteNumber }
      userErrors { message path }
    }
  }
`

const sameText = (a, b) =>
  String(a || '')
    .trim()
    .toLowerCase() ===
  String(b || '')
    .trim()
    .toLowerCase()

export async function findOrCreateJobberProperty(clientId, inputs) {
  const data = await executeJobberQuery(CLIENT_PROPERTIES_QUERY, { clientId })
  const properties = data?.client?.clientProperties?.nodes || []
  const match = properties.find((property) => sameText(property.address?.street1, inputs.propertyAddress))
  if (match) {
    return match.id
  }
  // No address on the estimate: use the client's only property if there is one.
  if (!inputs.propertyAddress && properties.length) {
    return properties[0].id
  }

  const created = await executeJobberQuery(CREATE_PROPERTY_MUTATION, {
    clientId,
    input: {
      properties: [
        {
          address: {
            street1: inputs.propertyAddress || 'Address not given',
            city: inputs.propertyCity || undefined,
            province: inputs.propertyState || undefined,
            postalCode: inputs.propertyZip || undefined,
          },
        },
      ],
    },
  })
  assertNoJobberUserErrors('propertyCreate', created)
  return created.propertyCreate.properties[0].id
}

/** Estimate quote inputs -> Jobber line items and message. Pure, so it is tested without Jobber. */
export function estimateToJobberQuote(inputs) {
  const systemKw = (Number(inputs.panelQuantity) * Number(inputs.panelWatts)) / 1000
  const lineItems = [
    {
      name: `Solar panel system, ${systemKw.toFixed(1)} kW`,
      description: [
        `${inputs.panelQuantity} panels at ${inputs.panelWatts} W`,
        inputs.annualProductionKwh
          ? `About ${Number(inputs.annualProductionKwh).toLocaleString('en-US')} kWh a year`
          : '',
        inputs.batteryMakeModel ? `Battery: ${inputs.batteryMakeModel} × ${inputs.batteryQuantity || 1}` : '',
        inputs.warrantyDetails,
      ]
        .filter(Boolean)
        .join('\n'),
      quantity: 1,
      unitPrice: Number(inputs.systemPrice) || 0,
      saveToProductsAndServices: false,
    },
  ]

  const message = [
    'Estimate from the "See if solar is right for you" form on our website.',
    `Utility: ${inputs.utilityProvider}.`,
    inputs.utilityRebate
      ? `Price is before the $${Number(inputs.utilityRebate).toLocaleString('en-US')} Austin Energy rebate.`
      : '',
    inputs.annualConsumptionKwh
      ? `Homeowner uses about ${Number(inputs.annualConsumptionKwh).toLocaleString('en-US')} kWh a year.`
      : '',
    'Measured from satellite data. Check on site before the final price.',
  ]
    .filter(Boolean)
    .join(' ')

  return { title: 'Solar estimate', message, lineItems }
}

/**
 * Best-effort push. Never throws, so a Jobber problem can't lose the lead.
 *
 * @param {object} params
 * @param {object} params.inputs  estimateToQuoteInputs() result
 * @param {string} [params.leadId]
 */
export async function sendEstimateToJobber({ inputs, leadId }) {
  if (!hasJobberCredentials()) {
    return { status: 'skipped', reason: 'JOBBER_CLIENT_ID / JOBBER_CLIENT_SECRET are not set' }
  }
  const connection = await getJobberConnection().catch(() => null)
  if (!isJobberConnected(connection)) {
    return { status: 'skipped', reason: 'Jobber is not connected' }
  }

  try {
    const clientId = await findOrCreateJobberClient({}, inputs)
    const propertyId = await findOrCreateJobberProperty(clientId, inputs)
    const { title, message, lineItems } = estimateToJobberQuote(inputs)

    const data = await executeJobberQuery(CREATE_QUOTE_MUTATION, {
      attributes: { clientId, propertyId, title, message, lineItems },
    })
    assertNoJobberUserErrors('quoteCreate', data)
    const quote = data.quoteCreate.quote
    return {
      status: 'created',
      jobberClientId: clientId,
      jobberQuoteId: quote.id,
      quoteNumber: quote.quoteNumber,
    }
  } catch (error) {
    console.error('[jobber] estimate quote failed', { leadId, error })
    return { status: 'failed', reason: error instanceof Error ? error.message : String(error) }
  }
}
