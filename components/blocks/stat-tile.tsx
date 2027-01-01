import { useId } from 'react'
import { cn } from 'cn'
import type { LucideIcon } from 'lucide-react'
import { ACCENTS, type Accent } from '@/lib/design/tones'

/** One number and what it counts, with icon, number and edge in one accent colour. */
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
  accent?: Accent
  className?: string
}) {
  const id = useId()
  const { text, edge } = ACCENTS[accent]

  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn(
        'tint-panel flex flex-col items-center justify-center gap-1 rounded-md px-2 py-5 text-center sm:px-3 md:px-5 md:py-6',
        edge,
        className,
      )}
    >
      {Icon && <Icon aria-hidden="true" className={cn('mb-1 size-8', text)} />}
      <span className={cn('text-[2rem] leading-tight font-bold wrap-anywhere tabular-nums', text)}>
        {value}
      </span>
      <span id={id} className="text-muted-foreground font-medium">
        {label}
      </span>
      {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
    </div>
  )
}
