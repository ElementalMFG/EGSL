import { cn } from 'cn'

/** A business fact the owner has not given yet: plain text, never a link (constitution VIII). */
export function OwnerTodo({ what, className }: { what: string; className?: string }) {
  return (
    <span
      className={cn(
        'border-warning/60 text-warning inline-block rounded-sm border border-dashed px-2 py-0.5 text-sm',
        className,
      )}
    >
      {`TODO(owner): ${what}`}
    </span>
  )
}
