'use client'

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { MenuIcon } from 'lucide-react'
import { useEarlyPress } from '@/components/shell/early-press'
import { isMarked, WithPathname, type Pathname } from '@/components/shell/with-pathname'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

/** From here on the menu stands beside the content: the same width as the `lg:` classes of the frame. */
const WIDE = '(min-width: 64rem)'

type Nav = readonly { label: string; href: string; icon: ReactNode }[]

/** "/admin" is the start of every admin address, so the longest one that fits is the current section. */
const currentOf = (nav: Nav, pathname: Pathname) =>
  nav.filter((item) => isMarked(item, pathname)).toSorted((a, b) => b.href.length - a.href.length)[0]

/** The sections of the admin area. The current one has a bar at its side, so colour is not its only mark. */
export function AdminNav({ nav }: { nav: Nav }) {
  const list = (pathname: Pathname) => {
    const current = currentOf(nav, pathname)
    return (
      <nav aria-label="Admin" className="px-3 py-4">
        <ul className="flex flex-col gap-1">
          {nav.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={item === current ? 'page' : undefined}
                className="text-muted-foreground hover:bg-muted hover:text-foreground aria-[current]:bg-neon-green/10 aria-[current]:text-brand aria-[current]:before:border-brand duration-fast relative flex min-h-11 items-center gap-3 rounded-sm px-3 py-2 font-medium -outline-offset-2 transition-colors aria-[current]:before:absolute aria-[current]:before:inset-y-2 aria-[current]:before:left-0 aria-[current]:before:border-l-3"
              >
                {item.icon}
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    )
  }
  return <WithPathname render={list} />
}

/** The button and the panel it opens, on screens too narrow for a menu at the side. */
export function AdminMenu({
  nav,
  className,
  children,
}: {
  nav: Nav
  className?: string
  /** Stands below the sections. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEarlyPress(button)

  // Beside the wide menu there is no button, so nobody could close a panel left open there.
  useEffect(() => {
    const wide = window.matchMedia(WIDE)
    const close = () => setOpen(false)
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])

  const closeAfterLink = ({ target }: MouseEvent) => {
    if (target instanceof Element && target.closest('a')) setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger ref={button} render={<Button variant="ghost" className={className} />}>
        <MenuIcon aria-hidden="true" className="size-6" />
        Menu
      </SheetTrigger>
      <SheetContent>
        <SheetHeader className="pb-0">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <div onClick={closeAfterLink} className="flex flex-1 flex-col justify-between">
          <AdminNav nav={nav} />
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
