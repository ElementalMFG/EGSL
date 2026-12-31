import { useId } from 'react'
import { cn } from 'cn'
import type { LucideIcon } from 'lucide-react'

/** One number and what it counts. The number is in the text typeface, like every quantity. */
export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  className,
}: {
  label: string
  value: string | number
  hint?: string
  icon?: LucideIcon
  className?: string
}) {
  const id = useId()

  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cn(
        'bg-card from-muted to-card flex items-start justify-between gap-4 rounded-xl border bg-linear-to-b to-60% p-6',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span id={id} className="text-muted-foreground font-medium">
          {label}
        </span>
        <span className="heading-gradient font-sans text-[2.5rem] leading-tight font-bold tracking-tight wrap-anywhere tabular-nums">
          {value}
        </span>
        {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
      </div>
      {Icon && (
        <span className="from-glow to-card text-brand flex size-11 shrink-0 items-center justify-center rounded-lg border bg-linear-to-b">
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
    </div>
  )
}
