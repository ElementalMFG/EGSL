import type { ReactNode } from 'react'
import Link from 'next/link'

/**
 * A centred card for sign-in pages, inside the public frame (FR-020). It holds the page's `<h1>`. As in the
 * original, the "EG" tile stands above it and the way back home below.
 */
export function AuthFrame({
  title,
  description,
  children,
}: {
  title: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12 md:py-19">
      <div
        aria-hidden="true"
        className="gradient-neon text-primary-foreground flex size-16 items-center justify-center rounded-lg text-2xl font-extrabold"
      >
        EG
      </div>
      <div className="bg-card border-neon-green/30 shadow-card flex w-full max-w-md flex-col gap-8 rounded-md border-2 p-6 sm:p-10">
        <div className="flex flex-col gap-3 text-center">
          <h1 className="heading-gradient text-4xl">{title}</h1>
          {description && <p className="text-muted-foreground text-pretty">{description}</p>}
        </div>
        {children}
      </div>
      <Link href="/" className="text-muted-foreground hover:text-brand py-1">
        Back to home
      </Link>
    </div>
  )
}
