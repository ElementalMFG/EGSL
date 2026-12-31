import { useId } from 'react'
import { cn } from 'cn'
import type { LucideIcon } from 'lucide-react'

/** One number and what it counts. */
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
      className={cn('tint-panel flex items-start justify-between gap-4 rounded-md p-6', className)}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span id={id} className="text-muted-foreground font-medium">
          {label}
        </span>
        <span className="heading-gradient text-[2.5rem] leading-tight font-bold tracking-tight wrap-anywhere tabular-nums">
          {value}
        </span>
        {hint && <span className="text-muted-foreground text-sm">{hint}</span>}
      </div>
      {Icon && (
        <span className="tint-panel text-brand flex size-11 shrink-0 items-center justify-center rounded-lg">
          <Icon aria-hidden="true" className="size-5" />
        </span>
      )}
    </div>
  )
}
