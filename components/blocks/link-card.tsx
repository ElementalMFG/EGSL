import Link from 'next/link'
import { ArrowRightIcon, type LucideIcon } from 'lucide-react'

/** A card that leads to one page, with its name and what is there. */
export function LinkCard({
  href,
  title,
  icon: Icon,
  children,
}: {
  href: string
  title: string
  icon: LucideIcon
  children: string
}) {
  return (
    <Link href={href} className="card-glow flex items-start gap-4 rounded-md p-6">
      <Icon aria-hidden="true" className="text-brand mt-1 size-7 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xl font-bold">{title}</span>
        <span className="text-muted-foreground">{children}</span>
      </span>
      <ArrowRightIcon aria-hidden="true" className="text-brand mt-1 size-5 shrink-0" />
    </Link>
  )
}
