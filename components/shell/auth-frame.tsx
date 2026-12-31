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
    // The light starts behind the header, which is clear at the top of the page.
    <div className="section-glow -mt-(--header-height) flex flex-1 items-center justify-center px-4 pt-28 pb-20 md:pt-36 md:pb-28">
      <div className="bg-card from-muted to-card inset-shadow-brand/50 shadow-brand-deep flex w-full max-w-md flex-col gap-8 rounded-2xl border bg-linear-to-b to-50% p-6 shadow-[0_0_5rem_-1rem] inset-shadow-[0_1px_0] sm:p-10">
        <div className="flex flex-col gap-3 text-center">
          <h1 className="heading-gradient text-4xl">{title}</h1>
          {description && <p className="text-muted-foreground text-pretty">{description}</p>}
        </div>
        {children}
      </div>
    </div>
  )
}
