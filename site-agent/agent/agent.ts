import { defineAgent } from 'eve'

export default defineAgent({
  // Routes through Vercel AI Gateway; the deployment authenticates with OIDC, so no API key is needed.
  model: 'anthropic/claude-sonnet-5.5',
  reasoning: 'high',
  // Claude Sonnet 5.5 on AI Gateway. Set explicitly so builds don't need the model catalog.
  modelContextWindowTokens: 1_000_000,
  limits: {
    // A weekly run reads many pages and files. Stop before a runaway loop costs real money.
    sessionUsage: ({ total }) =>
      (total.costUsd ?? 0) >= 8 || total.inputTokens - total.cacheReadTokens >= 3_000_000,
    sessionTimeoutMs: 6 * 60 * 60 * 1_000,
  },
})
