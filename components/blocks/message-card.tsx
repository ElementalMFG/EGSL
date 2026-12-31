import type { ReactNode } from 'react'

/** The one message of a page that has nothing else to show: not found, or failed. It holds the page's `<h1>`. */
export function MessageCard({
  title,
  description,
  above,
  alert = false,
  children,
}: {
  title: string
  description: ReactNode
  /** Stands over the card, where no header names the business. */
  above?: ReactNode
  /** For a fault: reads the message out, also when it comes back after "Try again". */
  alert?: boolean
  /** The ways on: one main button, and links. */
  children: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12 md:py-19">
      {above}
      <div className="bg-card border-neon-green/30 shadow-card flex w-full max-w-2xl flex-col items-center gap-8 rounded-md border-2 p-6 text-center sm:p-10">
        <div role={alert ? 'alert' : undefined} className="flex flex-col gap-3">
          <h1 className="heading-gradient text-4xl">{title}</h1>
          <p className="text-muted-foreground text-lg text-balance">{description}</p>
        </div>
        {children}
      </div>
    </div>
  )
}
