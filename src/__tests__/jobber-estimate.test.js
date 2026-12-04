import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/pool', () => ({}))
vi.mock('../lib/db/pool.js', () => ({ getSql: () => null, hasDatabaseUrl: () => false }))

const { estimateToJobberQuote } = await import('@/lib/jobber/estimate')

const inputs = {
  panelQuantity: 20,
  panelWatts: 400,
  annualProductionKwh: 11000,
  annualConsumptionKwh: 14400,
  batteryMakeModel: 'Tesla Powerwall 3',
  batteryQuantity: 1,
  warrantyDetails: '25-Year Panel Product and Performance Warranty',
  utilityProvider: 'Austin Energy',
  utilityRebate: 4000,
  systemPrice: 28000,
}

describe('estimateToJobberQuote', () => {
  it('makes one priced line for the system', () => {
    const { lineItems } = estimateToJobberQuote(inputs)
    expect(lineItems).toHaveLength(1)
    expect(lineItems[0]).toMatchObject({
      name: 'Solar panel system, 8.0 kW',
      quantity: 1,
      unitPrice: 28000,
      saveToProductsAndServices: false,
    })
    expect(lineItems[0].description).toContain('20 panels at 400 W')
    expect(lineItems[0].description).toContain('Battery: Tesla Powerwall 3 × 1')
  })

  it('names the rebate and never the federal tax credit', () => {
    const { message } = estimateToJobberQuote(inputs)
    expect(message).toContain('$4,000 Austin Energy rebate')
    expect(message.toLowerCase()).not.toContain('tax credit')
  })

  it('leaves the rebate out for other utilities', () => {
    const { message } = estimateToJobberQuote({ ...inputs, utilityProvider: 'Other', utilityRebate: 0 })
    expect(message).not.toContain('rebate')
  })
})
