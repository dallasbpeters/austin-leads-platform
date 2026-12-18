'use client'

import { useMotionValueEvent, useScroll } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'

import CloudBackground from '@/components/cloud-background'
import PortableTextContent from '@/components/portable-text-content'
import { Button } from '@/components/ui/button'

/*
 * The Detach & Reset story as rendered frames (scripts/house-animation), drawn
 * to a canvas from the scroll position: panels come off and stack, a new roof
 * sweeps across, the panels go back on. Frames are plain images, so the
 * licensed 3D model itself never reaches the browser. The frames have no sky:
 * the site's cloud layer shows through, in the visitor's time of day.
 */
const FRAME_COUNT = 96
const framePath = (index) => `/animations/detach-reset/frame-${String(index + 1).padStart(3, '0')}.webp`
// Extra scroll distance (beyond one viewport) used to scrub the animation. The
// taller this is, the slower/smoother the playback as the section is pinned.
const SCRUB_HEIGHT = '300vh'
// Latest start for the frame downloads after the section nears the viewport, if the browser is never idle.
const FRAME_LOAD_DELAY_MS = 2000

/** Every 8th frame first, so a rough version plays early, then the rest. */
const loadOrder = () => {
  const coarse = Array.from({ length: Math.ceil(FRAME_COUNT / 8) }, (_, i) => i * 8)
  const rest = Array.from({ length: FRAME_COUNT }, (_, i) => i).filter((i) => i % 8)
  return [...coarse, FRAME_COUNT - 1, ...rest]
}

/** Draws the nearest loaded frame, cropped to cover the canvas like object-fit: cover. */
function drawFrame(canvas, frames, index) {
  if (!canvas) {
    return
  }
  let frame = frames[index]
  for (let step = 1; !frame?.complete && step < FRAME_COUNT; step += 1) {
    frame = frames[index - step]?.complete ? frames[index - step] : frames[index + step]
  }
  if (!frame?.complete || !frame.naturalWidth) {
    return
  }
  const { width, height } = canvas
  const context = canvas.getContext('2d')
  // Frames are transparent around the house, so clear the last one first.
  context.clearRect(0, 0, width, height)
  const scale = Math.max(width / frame.naturalWidth, height / frame.naturalHeight)
  const w = frame.naturalWidth * scale
  const h = frame.naturalHeight * scale
  context.drawImage(frame, (width - w) / 2, (height - h) / 2, w, h)
}

const InstallProcess = ({
  eyebrow,
  title,
  body,
  // h1 when this section opens the page (no hero above it), so the page has a main heading.
  titleTag: TitleTag = 'h2',
  ctaHref = '#consultation',
  ctaLabel = 'Get a Free Quote',
}) => {
  const containerRef = useRef(null)
  const canvasRef = useRef(null)
  const frames = useRef([])
  const current = useRef(0)
  const [shouldLoad, setShouldLoad] = useState(false)

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  })

  const seekToProgress = (progress) => {
    const clamped = Math.min(Math.max(progress, 0), 1)
    current.current = Math.round(clamped * (FRAME_COUNT - 1))
    requestAnimationFrame(() => drawFrame(canvasRef.current, frames.current, current.current))
  }

  // Start loading the frames when the section nears the viewport.
  useEffect(() => {
    const node = containerRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setShouldLoad(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldLoad(true)
          observer.disconnect()
        }
      },
      { rootMargin: '800px' },
    )

    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  /*
   * On /detach-reset this section opens the page, so the frames (about 8 MB) would
   * compete with the page's own scripts and first paint. Start them when the
   * browser is idle after the first paint.
   */
  useEffect(() => {
    if (!shouldLoad) {
      return
    }
    const loadFrames = () => {
      // With reduced motion, show only the finished house.
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const order = reduced ? [FRAME_COUNT - 1] : loadOrder()
      for (const index of order) {
        const image = new Image()
        image.decoding = 'async'
        image.addEventListener('load', () => {
          const shown = reduced ? FRAME_COUNT - 1 : current.current
          if (Math.abs(index - shown) < 4) {
            drawFrame(canvasRef.current, frames.current, shown)
          }
        })
        image.src = framePath(index)
        frames.current[index] = image
      }
    }
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = setTimeout(loadFrames, FRAME_LOAD_DELAY_MS)
      return () => clearTimeout(timer)
    }
    const idle = window.requestIdleCallback(loadFrames, { timeout: FRAME_LOAD_DELAY_MS })
    return () => window.cancelIdleCallback(idle)
  }, [shouldLoad])

  // Keep the canvas at the screen's pixel size, and redraw when it changes.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(canvas.clientWidth * ratio)
      canvas.height = Math.round(canvas.clientHeight * ratio)
      drawFrame(canvas, frames.current, current.current)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  // Drive the current frame directly from scroll position (scroll-scrubbed playback).
  useMotionValueEvent(scrollYProgress, 'change', (progress) => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seekToProgress(progress)
    }
  })

  return (
    <div ref={containerRef} className="cloud-theme-section relative" style={{ height: SCRUB_HEIGHT }}>
      {/* Header, supporting text and action buttons overlaid on top */}

      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <CloudBackground density="regular" className="cloud-background--large" />
        <div className="absolute left-[50%] z-10 w-full translate-x-[-50%] transform pt-40">
          <div className="cloud-theme-section__readable mx-auto w-full max-w-4xl px-6 text-center">
            {eyebrow ? (
              <p className="cloud-theme-section__eyebrow mb-5 text-xs font-semibold tracking-[0.24em] uppercase">
                {eyebrow}
              </p>
            ) : null}
            {title ? (
              <TitleTag className="type-accent cloud-theme-section__heading m-0 text-[clamp(2.25rem,4vw,4.5rem)] leading-[0.95] font-black">
                {title}
              </TitleTag>
            ) : null}
            {body ? (
              <PortableTextContent
                value={body}
                className="cloud-theme-section__body mx-auto mt-4 max-w-2xl text-lg leading-8"
              />
            ) : null}
            {ctaHref && ctaLabel ? (
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Button variant="outline" href={ctaHref} className="text-white">
                  {ctaLabel}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        {/* Scroll-scrubbed frames, drawn to cover the viewport */}
        <canvas
          ref={canvasRef}
          className="cloud-lit absolute inset-0 z-5 h-screen w-full"
          role="img"
          aria-label="A house with solar panels: the panels come off and are stacked, a new roof goes on, and the panels go back on."
        />
      </div>
    </div>
  )
}

export default InstallProcess
