import { useId } from 'react'
import { cn } from 'cn'
import type { LucideIcon } from 'lucide-react'

// Text and edge of each accent. Purple text has its own lighter shade.
const ACCENTS = {
  green: { text: 'text-neon-green', edge: '[--edge:var(--color-neon-green)]' },
  cyan: { text: 'text-neon-cyan', edge: '[--edge:var(--color-neon-cyan)]' },
  purple: { text: 'text-neon-purple-text', edge: '[--edge:var(--color-neon-purple)]' },
  orange: { text: 'text-neon-orange', edge: '[--edge:var(--color-neon-orange)]' },
}

/** One number and what it counts, with number, icon and edge in one accent colour. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'green',
  className,
}: {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  accent?: keyof typeof ACCENTS
  className?: string
}) {
  const id = useId()
  const { text, edge } = ACCENTS[accent]

  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn('tint-panel flex items-start justify-between gap-4 rounded-md p-6', edge, className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span id={id} className="text-muted-foreground font-medium">
          {label}
        </span>
        <span
          className={cn(
            'text-[2.5rem] leading-tight font-bold tracking-tight wrap-anywhere tabular-nums',
            text,
          )}
        >
          {value}
        </span>
        {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
      </div>
      {Icon && (
        <span className={cn('tint-panel flex size-11 shrink-0 items-center justify-center rounded-lg', text)}>
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
    </div>
  )
}
