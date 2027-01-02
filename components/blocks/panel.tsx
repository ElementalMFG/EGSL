import type { ReactNode } from 'react'

/** One part of a page where somebody works, such as the Team page or the account page. */
export function Panel({
  id,
  title,
  lead,
  children,
}: {
  /** Of the heading, which names the part. */
  id: string
  title: string
  lead?: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="bg-card border-neon-green/30 shadow-card flex min-w-0 flex-col gap-5 rounded-md border-2 p-5 md:p-6"
    >
      <div className="flex flex-col gap-2">
        <h2 id={id} className="text-2xl">
          {title}
        </h2>
        {lead && <p className="text-muted-foreground text-pretty">{lead}</p>}
      </div>
      {children}
    </section>
  )
}
