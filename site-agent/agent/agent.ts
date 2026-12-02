import { defineAgent } from 'eve'

export default defineAgent({
  // Routes through Vercel AI Gateway; the deployment authenticates with OIDC, so no API key is needed.
  model: 'anthropic/claude-sonnet-5.5',
  reasoning: 'high',
  // Claude Sonnet 5.5 on AI Gateway. Set explicitly so builds don't need the model catalog.
  modelContextWindowTokens: 1_000_000,
  limits: {
    // A nightly run reads several pages and files. Cap it near $3 so a runaway loop can't cost real money (about $90 a month at most).
    sessionUsage: ({ total }) =>
      (total.costUsd ?? 0) >= 3 || total.inputTokens - total.cacheReadTokens >= 1_200_000,
    sessionTimeoutMs: 6 * 60 * 60 * 1_000,
  },
})
