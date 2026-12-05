'use client'

import { useEffect, useRef } from 'react'

import { tiktokUsername } from '@/lib/platform/tiktok'

const EMBED_SCRIPT = 'https://www.tiktok.com/embed.js'

/*
 * A TikTok creator embed from rich text (Studio: TikTok profile). TikTok fills
 * it with the account's newest videos, so it stays current with no edits.
 *
 * It is TikTok's own "Embed creator" code. TikTok's script turns the quote
 * block into a frame, but it only scans the page when it loads. So each embed
 * adds a fresh copy of the script, and moving between pages still works.
 * Until the script runs, the block is a plain link to the profile.
 */
export const TikTokProfile = ({ value }) => {
  const containerRef = useRef(null)
  const username = tiktokUsername(value?.username)

  useEffect(() => {
    const container = containerRef.current
    if (!container || !username) {
      return
    }
    const script = document.createElement('script')
    script.src = EMBED_SCRIPT
    script.async = true
    container.append(script)
    return () => script.remove()
  }, [username])

  if (!username) {
    return null
  }
  const profileUrl = `https://www.tiktok.com/@${username}`
  return (
    <div ref={containerRef} className="tiktok-profile" data-third-party-embed="tiktok">
      <blockquote
        className="tiktok-embed"
        cite={profileUrl}
        data-unique-id={username}
        data-embed-from="embed_page"
        data-embed-type="creator"
      >
        <section>
          <a target="_blank" rel="noopener noreferrer" href={`${profileUrl}?refer=creator_embed`}>
            @{username} on TikTok
          </a>
        </section>
      </blockquote>
    </div>
  )
}
