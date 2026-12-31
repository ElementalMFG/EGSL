import type { ReactNode } from 'react'
import { cn } from 'cn'

/**
 * The heading of a section, with an optional line below it. Pass `id` to name the section through
 * `aria-labelledby`. In a centred section, pass `className="items-center text-center"`.
 */
export function SectionHeading({
  title,
  level = 2,
  description,
  id,
  className,
}: {
  title: string
  level?: 2 | 3
  description?: ReactNode
  id?: string
  className?: string
}) {
  const Heading = level === 2 ? 'h2' : 'h3'

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <Heading id={id} className="heading-gradient">
        {title}
      </Heading>
      {description && <p className="text-muted-foreground max-w-prose text-pretty">{description}</p>}
    </div>
  )
}
