import type { CSSProperties } from 'react'
import { cn } from 'cn'

// Where each lamp hangs, how far its beam leans to the right, and when it comes on. The outer pairs cross
// over the logo; phones have room for three.
const LAMPS = [
  { x: 6, lean: 36, delay: 240, phone: false },
  { x: 26, lean: 15, delay: 120, phone: true },
  { x: 50, lean: 0, delay: 0, phone: true },
  { x: 74, lean: -15, delay: 120, phone: true },
  { x: 94, lean: -36, delay: 240, phone: false },
]

/** The lit stage behind the home page: a truss with lamps, their beams, and light on the floor. */
export function Stage() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="stage-floor absolute inset-x-0 bottom-0 h-1/2" />
      {LAMPS.map(({ x, lean, delay, phone }) => (
        <div
          key={x}
          className={cn('stage-lamp absolute inset-0', !phone && 'max-md:hidden')}
          style={{ '--x': `${x}%`, '--lean': `${lean}deg`, '--delay': `${delay}ms` } as CSSProperties}
        />
      ))}
      <div className="stage-truss absolute inset-x-0 top-(--header-height) h-3" />
    </div>
  )
}
