'use client'

import { useState, type CSSProperties } from 'react'
import { RotateCcwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

const PARTS = [
  { name: 'Sample title', delay: 0, look: 'heading-gradient text-4xl font-bold' },
  { name: 'Sample lead', delay: 150, look: 'text-muted-foreground text-lg' },
  { name: 'Sample label', delay: 300, look: 'tint-panel rounded-md px-3 py-1.5 font-medium' },
]

/** The parts of a hero, which arrive as the page opens, and again at the press of the button. */
export function ArrivalSample() {
  const [round, setRound] = useState(0)

  return (
    <div className="flex flex-col items-start gap-6">
      {/* A new key makes them new parts, which arrive again. */}
      <div key={round} className="flex flex-col items-start gap-3">
        {PARTS.map(({ name, delay, look }) => (
          <div key={name} className="arrive" style={{ '--delay': `${delay}ms` } as CSSProperties}>
            <span className={`inline-block ${look}`}>{name}</span>
          </div>
        ))}
      </div>
      <Button variant="outline" onClick={() => setRound(round + 1)}>
        <RotateCcwIcon aria-hidden="true" /> Play again
      </Button>
    </div>
  )
}
