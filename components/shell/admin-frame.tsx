import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/blocks/logo'
import { AdminMenu, AdminNav } from '@/components/shell/admin-nav'
import { RememberEarlyPress } from '@/components/shell/early-press'
import { SkipLink } from '@/components/shell/skip-link'

const wayBack = (
  <div className="border-border border-t p-3">
    <Link
      href="/"
      className="text-muted-foreground hover:text-foreground duration-fast flex min-h-11 items-center gap-3 rounded-sm px-3 -outline-offset-2 transition-colors"
    >
      <ArrowLeftIcon aria-hidden="true" className="size-5 shrink-0" />
      Back to website
    </Link>
  </div>
)

/**
 * The frame of every admin page (FR-016): plain black, with one menu, which stands at the side from 1024
 * pixels and folds behind a button below. The first entry of `nav` is the start page of the admin area. Pages
 * inside it render no `<main>` and no `<h1>` of their own.
 */
export function AdminFrame({
  title,
  nav,
  actions,
  children,
}: {
  title: string
  nav: readonly { label: string; href: string; icon: LucideIcon }[]
  /** Buttons for the whole page, beside the title. */
  actions?: ReactNode
  children: ReactNode
}) {
  // Drawn here, because a component cannot be handed to the browser's part of the menu.
  const items = nav.map(({ icon: Icon, ...item }) => ({
    ...item,
    icon: <Icon aria-hidden="true" className="size-5 shrink-0" />,
  }))
  const [start] = nav

  return (
    <>
      <SkipLink />
      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Without scripts nothing could unfold the menu, so there it is never folded. */}
        <header className="bg-background border-border sticky top-0 z-40 border-b lg:h-dvh lg:w-64 lg:shrink-0 lg:overflow-y-auto lg:border-r lg:border-b-0 noscript:static lg:noscript:sticky">
          <RememberEarlyPress />
          <div className="flex min-h-full flex-col">
            <div className="lg:border-border flex h-(--header-height) shrink-0 items-center justify-between gap-4 px-4 md:px-8 lg:border-b lg:px-6">
              {start && (
                <Link href={start.href} className="flex min-h-11 items-center rounded-sm">
                  <Logo name="Admin Portal" />
                </Link>
              )}
              <AdminMenu nav={items} className="-mr-3 lg:hidden noscript:hidden">
                {wayBack}
              </AdminMenu>
            </div>
            <div className="hidden flex-1 flex-col justify-between lg:flex noscript:flex">
              <AdminNav nav={items} />
              {wayBack}
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[87.5rem] min-w-0 flex-1 flex-col gap-8 px-4 py-8 outline-none md:px-8"
        >
          {/* No <header>: inside it, the first button of the page would count as part of the menu. */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="text-4xl">{title}</h1>
            {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </>
  )
}
