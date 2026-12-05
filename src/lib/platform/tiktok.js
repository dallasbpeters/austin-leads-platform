/** A TikTok video link, like https://www.tiktok.com/@name/video/7300000000000000000. Group 2 is the video id. */
export const TIKTOK_VIDEO_URL = /^https:\/\/(www\.)?tiktok\.com\/@[\w.-]+\/video\/(\d+)/u

/**
 * The TikTok username in a profile link or handle, without the "@".
 * Accepts "name", "@name", or "https://www.tiktok.com/@name". Returns '' for anything else.
 *
 * @param {string} value - Handle or profile link.
 * @returns {string} The username, or ''.
 */
export function tiktokUsername(value) {
  const text = String(value || '').trim()
  const fromUrl = text.match(/^https:\/\/(www\.)?tiktok\.com\/@([\w.]+)\/?(\?.*)?$/u)?.[2]
  const handle = fromUrl ?? text.replace(/^@/u, '')
  return /^[\w.]{2,24}$/u.test(handle) ? handle : ''
}
