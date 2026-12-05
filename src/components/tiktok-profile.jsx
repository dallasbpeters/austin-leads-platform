import { tiktokUsername } from '@/lib/platform/tiktok'

/*
 * A TikTok creator embed from rich text (Studio: TikTok profile). TikTok fills
 * it with the account's newest videos, so it stays current with no edits.
 *
 * It is TikTok's profile frame (tiktok.com/embed/@name), loaded directly.
 * TikTok's embed.js, which turns a quote block into this frame, often failed
 * to load and left only a link.
 */
export const TikTokProfile = ({ value }) => {
  const username = tiktokUsername(value?.username)
  if (!username) {
    return null
  }
  return (
    <div className="tiktok-profile" data-third-party-embed="tiktok">
      <iframe
        className="tiktok-profile__frame"
        src={`https://www.tiktok.com/embed/@${username}`}
        title={`Newest TikTok videos from @${username}`}
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        allow="encrypted-media; fullscreen; picture-in-picture"
        loading="lazy"
      />
    </div>
  )
}
