import type { ReactNode } from 'react'
import { cn } from 'cn'
import { TONES, type Tone } from '@/lib/design/tones'

/**
 * The heading of a section, with an optional line below it. The gradient runs over the letters only. Pass
 * `id` to name the section through `aria-labelledby`. In a centred section, pass
 * `className="items-center text-center"`.
 */
export function SectionHeading({
  title,
  level = 2,
  tone = 'neon',
  description,
  id,
  className,
}: {
  title: string
  level?: 2 | 3
  tone?: Tone
  description?: ReactNode
  id?: string
  className?: string
}) {
  const Heading = level === 2 ? 'h2' : 'h3'

  return (
    <div className={cn('flex flex-col items-start gap-3', className)}>
      <Heading id={id} className={TONES[tone].text}>
        {title}
      </Heading>
      {description && <p className="text-muted-foreground max-w-prose text-pretty">{description}</p>}
    </div>
  )
}
