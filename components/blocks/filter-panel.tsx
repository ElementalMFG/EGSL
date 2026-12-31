import { useId, type ReactNode } from 'react'
import { cn } from 'cn'
import { SlidersHorizontalIcon, XIcon } from 'lucide-react'
import Link from 'next/link'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'

/**
 * A frame around the filters of a list. `count` is how many are on, and `clearHref` the address of the
 * list without them, because filters live in the address.
 */
export function FilterPanel({
  title,
  level = 2,
  count,
  clearHref,
  children,
  className,
}: {
  title: string
  level?: 2 | 3
  count: number
  clearHref: string
  children: ReactNode
  className?: string
}) {
  const id = useId()
  const Heading = level === 2 ? 'h2' : 'h3'

  return (
    <section aria-labelledby={id} className={cn('bg-card rounded-xl border', className)}>
      <div className="from-muted to-card flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 rounded-t-[inherit] border-b bg-linear-to-b px-5 py-3">
        <SlidersHorizontalIcon aria-hidden="true" className="text-brand size-5" />
        <Heading id={id} className="text-lg">
          {title}
        </Heading>
        {count > 0 && <Badge className="ml-auto">{count} active</Badge>}
      </div>
      <div className="flex flex-col gap-6 p-5">{children}</div>
      {count > 0 && (
        <div className="border-t p-5">
          <Link href={clearHref} className={buttonVariants({ variant: 'outline', className: 'w-full' })}>
            <XIcon aria-hidden="true" /> Clear filters
          </Link>
        </div>
      )}
    </section>
  )
}
