import { describe, expect, it, vi } from 'vitest'

import { fetchWithPublishedFallback } from '@/lib/platform/content'

const publishedFetch = vi.fn(async () => ({ slug: 'roofing-partners', source: 'published' }))

vi.mock(import('@/sanity/client'), () => ({
  getSanityServerClient: () => ({ fetch: publishedFetch }),
  hasSanityViewerToken: () => true,
  sanityAgentWriteClient: null,
  sanityClient: null,
  sanityContextClient: null,
  sanityServerClient: null,
  sanityWriteClient: null,
}))

vi.mock(import('next/headers'), () => ({
  draftMode: async () => ({ isEnabled: true }),
  headers: async () => new Headers({ host: 'texassolarandroofingpros.com' }),
}))

const unauthorized = Object.assign(new Error('Unauthorized - Session not found'), { statusCode: 401 })
const failingDraftClient = {
  fetch: async () => {
    throw unauthorized
  },
}

describe(fetchWithPublishedFallback, () => {
  it('serves published content when a draft read is rejected', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const result = await fetchWithPublishedFallback({
      client: failingDraftClient,
      isDraft: true,
      query: '*[0]',
      params: {},
      fetchOptions: {},
    })
    expect(result).toStrictEqual({ slug: 'roofing-partners', source: 'published' })
  })

  it('still throws outside draft mode so the caller can fall back', async () => {
    await expect(
      fetchWithPublishedFallback({
        client: failingDraftClient,
        isDraft: false,
        query: '*[0]',
        params: {},
        fetchOptions: {},
      }),
    ).rejects.toThrow('Session not found')
  })
})
