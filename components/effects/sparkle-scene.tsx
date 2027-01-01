'use client'

import { useEffect, useRef } from 'react'
import type { Sparkles } from './sparkles'

/** Lets the browser do its own work, such as answering a press, before what follows. */
const nextTask = () => new Promise((resolve) => setTimeout(resolve))

/** Gives the canvas the pixels for its place on the page. Whether that was a change, which empties it. */
export function fitCanvas(canvas: HTMLCanvasElement) {
  const density = Math.min(window.devicePixelRatio, 1.5)
  const width = Math.round(canvas.clientWidth * density)
  const height = Math.round(canvas.clientHeight * density)
  if (canvas.width === width && canvas.height === height) return false
  canvas.width = width
  canvas.height = height
  return true
}

const COLOURS = ['var(--neon-green)', 'var(--neon-cyan)', 'var(--neon-purple-text)']

/**
 * The sparkle behind the words of its nearest positioned parent, which needs `isolate`. It draws while
 * `<html data-effects="playing">` is set, whoever sets it. Until its first picture, and wherever it cannot
 * be drawn, still dots are there instead.
 */
export function SparkleScene() {
  const holder = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const page = document.documentElement
    // A new canvas each time, because a drawing context that was given back cannot be used again.
    const canvas = document.createElement('canvas')
    canvas.className = 'pointer-events-none absolute inset-0 -z-10 size-full motion-reduce:hidden'
    holder.current?.prepend(canvas)

    let sparkles: Sparkles | null = null
    let context: WebGL2RenderingContext | null = null
    let asked = false
    let left = false

    const isPlaying = () => page.dataset.effects === 'playing'
    const load = async () => {
      asked = true
      // The longest step of all, and it cannot be split: it gets a task of its own.
      await nextTask()
      if (left) return
      // Before the context is there, because a change afterwards waits for the graphics chip.
      fitCanvas(canvas)
      context = canvas.getContext('webgl2', {
        antialias: false,
        depth: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: true,
      })
      if (!context) return
      await nextTask()
      // Without the script the still dots stay, and the browser itself reports the missing file.
      const script = await import('./sparkles').catch(() => null)
      if (!script || left) return
      const colours = COLOURS.map((colour) => {
        canvas.style.color = colour
        return getComputedStyle(canvas).color
      })
      sparkles = script.startSparkles(canvas, colours, isPlaying())
    }
    const follow = () => {
      if (sparkles) return isPlaying() ? sparkles.play() : sparkles.pause()
      if (asked || !isPlaying() || document.readyState !== 'complete') return
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) void load()
    }

    const mark = new MutationObserver(follow)
    mark.observe(page, { attributeFilter: ['data-effects'] })
    window.addEventListener('load', follow)
    follow()

    return () => {
      left = true
      mark.disconnect()
      window.removeEventListener('load', follow)
      // Also while the script is still on its way: a browser has room for only a few contexts.
      if (sparkles) sparkles.stop()
      else context?.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    }
  }, [])

  return (
    <div ref={holder} aria-hidden="true" className="group contents">
      {/* Around the words and not behind them, where a dot would disturb the letters. */}
      <div className="still-sparkles mask-radial-to-background pointer-events-none absolute inset-0 -z-10 mask-radial-[min(52vw,30rem)_56%] mask-radial-from-transparent mask-radial-from-92% mask-radial-to-100% mask-radial-at-center motion-safe:group-has-data-drawn:hidden" />
    </div>
  )
}
