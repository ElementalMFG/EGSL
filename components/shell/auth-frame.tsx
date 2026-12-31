import type { ReactNode } from 'react'

/** A centred card for sign-in pages, inside the public frame (FR-020). It holds the page's `<h1>`. */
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
    <div className="flex flex-1 items-center justify-center px-4 py-16 md:py-24">
      <div className="bg-card border-neon-green/30 shadow-card flex w-full max-w-md flex-col gap-8 rounded-md border-2 p-6 sm:p-10">
        <div className="flex flex-col gap-3 text-center">
          <h1 className="heading-gradient text-4xl">{title}</h1>
          {description && <p className="text-muted-foreground text-pretty">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}
