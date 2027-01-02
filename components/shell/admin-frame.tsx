import type { ReactNode } from 'react'
import Link from 'next/link'
import { ArrowLeftIcon, LogOutIcon, type LucideIcon } from 'lucide-react'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { Logo } from '@/components/blocks/logo'
import { AdminMenu, AdminNav } from '@/components/shell/admin-nav'
import { RememberEarlyPress } from '@/components/shell/early-press'
import { SkipLink } from '@/components/shell/skip-link'

const ENTRY =
  'text-muted-foreground hover:text-foreground duration-fast flex min-h-11 w-full items-center gap-3 rounded-sm px-3 -outline-offset-2 transition-colors'

/**
 * The frame of the admin area (FR-016): plain black, with one menu, which stands at the side from 1024 pixels
 * and folds behind a button below. It belongs in a layout, so the menu keeps its place and the focus between
 * pages. The first entry of `nav` is the start page. Each page puts its contents in `<AdminPage>`.
 */
export function AdminFrame({
  nav,
  signOut,
  children,
}: {
  nav: readonly { label: string; href: string; icon: LucideIcon }[]
  /** Whether there is a button to sign out. */
  signOut?: boolean
  children: ReactNode
}) {
  // Drawn here, because a component cannot be handed to the browser's part of the menu.
  const items = nav.map(({ icon: Icon, ...item }) => ({
    ...item,
    icon: <Icon aria-hidden="true" className="size-5 shrink-0" />,
  }))
  const [start] = nav
  const waysOut = (
    <div className="border-border border-t p-3">
      <Link href="/" className={ENTRY}>
        <ArrowLeftIcon aria-hidden="true" className="size-5 shrink-0" />
        Back to website
      </Link>
      {signOut && (
        <SignOutForm>
          <button type="submit" className={ENTRY}>
            <LogOutIcon aria-hidden="true" className="size-5 shrink-0" />
            Sign out
          </button>
        </SignOutForm>
      )}
    </div>
  )

  return (
    <>
      <SkipLink />
      <div className="flex flex-1 flex-col lg:pl-64 print:pl-0">
        {/* Fixed at the side, or the page would scroll when an item in it gets the focus. Without scripts nothing
            could unfold the menu, so there it is never folded. */}
        <header className="bg-background border-border sticky top-0 z-40 border-b lg:fixed lg:bottom-0 lg:left-0 lg:w-64 lg:border-r lg:border-b-0 print:hidden noscript:static lg:noscript:fixed">
          <RememberEarlyPress />
          <div className="flex h-full flex-col">
            <div className="lg:border-border flex h-(--header-height) shrink-0 items-center justify-between gap-4 px-4 md:px-8 lg:border-b lg:px-6">
              {start && (
                <Link href={start.href} className="flex min-h-11 items-center rounded-sm">
                  <Logo name="Admin Portal" />
                </Link>
              )}
              <AdminMenu nav={items} className="-mr-3 lg:hidden noscript:hidden">
                {waysOut}
              </AdminMenu>
            </div>
            <div className="hidden min-h-0 flex-1 flex-col lg:flex noscript:flex">
              <AdminNav nav={items} />
              {waysOut}
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-[87.5rem] min-w-0 flex-1 flex-col gap-8 px-4 py-8 outline-none md:px-8"
        >
          {children}
        </main>
      </div>
    </>
  )
}

/** The title, actions and contents of one admin page, inside the frame. It brings the page's only `<h1>`. */
export function AdminPage({
  title,
  actions,
  children,
}: {
  title: string
  /** Buttons for the whole page, beside the title. */
  actions?: ReactNode
  children: ReactNode
}) {
  return (
    <>
      {/* No <header>: inside it, the first button of the page would count as part of the menu. */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 className="text-4xl">{title}</h1>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
      {children}
    </>
  )
}
