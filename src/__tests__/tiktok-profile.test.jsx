import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { TikTokProfile } from '@/components/tiktok-profile'
import { tiktokUsername } from '@/lib/platform/tiktok'

describe(tiktokUsername, () => {
  it('reads a handle or a profile link, and rejects anything else', () => {
    expect(
      ['texas.solar.and.ro', '@texas.solar.and.ro', 'https://www.tiktok.com/@texas.solar.and.ro?lang=en'].map(
        tiktokUsername,
      ),
    ).toStrictEqual(['texas.solar.and.ro', 'texas.solar.and.ro', 'texas.solar.and.ro'])
    expect(['', 'not a name', 'https://example.com/@x', undefined].map(tiktokUsername)).toStrictEqual([
      '',
      '',
      '',
      '',
    ])
  })
})

describe(TikTokProfile, () => {
  it('renders TikTok’s creator embed with a link fallback', () => {
    const html = renderToStaticMarkup(<TikTokProfile value={{ username: '@texas.solar.and.ro' }} />)
    expect(html).toContain('data-embed-type="creator"')
    expect(html).toContain('data-unique-id="texas.solar.and.ro"')
    expect(html).toContain('href="https://www.tiktok.com/@texas.solar.and.ro?refer=creator_embed"')
  })

  it('shows nothing without a valid username', () => {
    expect(renderToStaticMarkup(<TikTokProfile value={{ username: 'bad name' }} />)).toBe('')
  })

  it('renders from rich text', async () => {
    const { default: PortableTextContent } = await import('@/components/portable-text-content')
    const html = renderToStaticMarkup(
      <PortableTextContent value={[{ _type: 'tiktokProfile', _key: 'a', username: 'texas.solar.and.ro' }]} />,
    )
    expect(html).toContain('class="tiktok-profile"')
  })
})
