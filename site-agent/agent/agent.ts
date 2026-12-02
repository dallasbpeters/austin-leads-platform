import { defineAgent } from 'eve'
import { anthropic } from 'eve/models/anthropic'

// With ANTHROPIC_API_KEY set, call Anthropic directly and bill Dallas's Anthropic account.
// Without it, route through Vercel AI Gateway (OIDC auth), which needs paid AI Gateway credits.
const direct = Boolean(process.env.ANTHROPIC_API_KEY?.trim())

export default defineAgent({
  model: direct ? anthropic('claude-sonnet-5-5') : 'anthropic/claude-sonnet-5.5',
  reasoning: 'high',
  // Set explicitly so builds don't need the model catalog.
  modelContextWindowTokens: 1_000_000,
  limits: {
    // Runs twice a week. Cap each run near $5 so a runaway loop can't cost real money (about $45 a month at most).
    // Direct Anthropic calls may not report cost, so the token caps are the backstop.
    sessionUsage: ({ total }) =>
      (total.costUsd ?? 0) >= 5 ||
      total.inputTokens - total.cacheReadTokens >= 2_000_000 ||
      total.outputTokens >= 150_000,
    sessionTimeoutMs: 6 * 60 * 60 * 1_000,
  },
})
