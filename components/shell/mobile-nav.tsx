'use client'

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { cn } from 'cn'
import { MenuIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useEarlyPress } from '@/components/shell/early-press'
import { isChildMarked, isMarked, WithPathname, type Pathname } from '@/components/shell/with-pathname'
import { TONES } from '@/lib/design/tones'
import type { NavEntry } from '@/lib/navigation/site-nav'

/** From here on the header shows the wide menu: the same width as its `xl:` classes. */
const WIDE = '(min-width: 80rem)'

type SectionsProps = { nav: readonly NavEntry[]; pathname: Pathname; onChoose: () => void }

function Sections({ nav, pathname, onChoose }: SectionsProps) {
  const link = ({ href, label }: NavEntry, current: boolean, className: string, name = '') => (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      onClick={onChoose}
      className={cn(
        'hover:bg-muted flex items-center rounded-sm border-l-2 border-transparent px-4 -outline-offset-2',
        'aria-[current]:border-brand aria-[current]:bg-muted aria-[current]:text-brand',
        className,
      )}
    >
      <span className={name}>{label}</span>
    </Link>
  )

  return (
    <nav aria-label="Main" className="px-1.5">
      <ul className="flex flex-col gap-1">
        {nav.map((entry) => (
          <li key={entry.href}>
            {entry.children ? (
              // The first link carries the section's name, in the gradient of its drop-down.
              <ul className="border-border border-b pb-3" aria-label={entry.label}>
                {entry.children.map((child, i) => (
                  <li key={child.href}>
                    {link(
                      child,
                      isChildMarked(entry, child, pathname),
                      i === 0 ? 'min-h-12 text-2xl font-bold' : 'text-muted-foreground min-h-11 pl-8',
                      i === 0 ? TONES[entry.tone ?? 'neon'].text : undefined,
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              link(entry, isMarked(entry, pathname), 'min-h-12 text-2xl font-bold')
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** The menu button and its panel, on screens too narrow for the wide menu (research R5). */
export function MobileNav({
  nav,
  accountSlot,
  basketSlot,
  className,
}: {
  nav: readonly NavEntry[]
  /** Shown here only at the widths where the header row has no room for them. */
  accountSlot?: ReactNode
  basketSlot?: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEarlyPress(button)

  // The wide header has no menu button, so nobody could close a menu left open there.
  useEffect(() => {
    const wide = window.matchMedia(WIDE)
    const close = () => setOpen(false)
    wide.addEventListener('change', close)
    return () => wide.removeEventListener('change', close)
  }, [])

  // A link leads away. A button may have opened something that lives in this menu and would go with it.
  const closeAfterLink = ({ target }: MouseEvent) => {
    if (target instanceof Element && target.closest('a')) setOpen(false)
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger ref={button} render={<Button variant="ghost" size="icon" className={className} />}>
        <MenuIcon aria-hidden="true" className="size-6" />
        <span className="sr-only">Menu</span>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        {(accountSlot || basketSlot) && (
          <div
            onClick={closeAfterLink}
            className={cn(
              'flex flex-wrap items-center gap-2 px-6',
              accountSlot ? 'lg:hidden' : 'min-[390px]:hidden',
            )}
          >
            {accountSlot}
            {basketSlot && <div className="min-[390px]:hidden">{basketSlot}</div>}
          </div>
        )}
        <WithPathname
          render={(pathname) => <Sections nav={nav} pathname={pathname} onChoose={() => setOpen(false)} />}
        />
      </SheetContent>
    </Sheet>
  )
}
