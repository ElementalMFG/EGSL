'use client'

import { useRef } from 'react'
import Link from 'next/link'
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu'
import { useEarlyPress } from '@/components/shell/early-press'
import { isChildMarked, isMarked, WithPathname, type Pathname } from '@/components/shell/with-pathname'
import type { NavEntry } from '@/lib/navigation/site-nav'

type Props = { nav: readonly NavEntry[]; className?: string }

function Sections({ nav, className, pathname }: Props & { pathname: Pathname }) {
  const lastOpened = useRef<HTMLButtonElement | null>(null)
  const menu = useRef<HTMLElement>(null)
  useEarlyPress(menu)

  return (
    <NavigationMenu
      ref={menu}
      aria-label="Main"
      className={className}
      onValueChange={(value, details) => {
        // Drop-downs open on a press or a key, never because the pointer passes by.
        if (details.reason === 'trigger-hover') return details.cancel()
        const { target } = details.event
        if (value !== null && target instanceof Element) lastOpened.current = target.closest('button')
      }}
      onOpenChangeComplete={(open) => {
        // Base UI leaves focus where a press outside put it. When that is nowhere the Tab key can
        // reach (the page, or <main>), it goes back to the section's name.
        const focused = document.activeElement
        if (!open && focused instanceof HTMLElement && focused.tabIndex < 0) {
          lastOpened.current?.focus({ preventScroll: true })
        }
      }}
    >
      <NavigationMenuList>
        {nav.map((entry) => {
          const current = isMarked(entry, pathname)
          return (
            <NavigationMenuItem key={entry.href}>
              {entry.children ? (
                <>
                  <NavigationMenuTrigger
                    aria-current={current || undefined}
                    data-active={current || undefined}
                  >
                    {entry.label}
                  </NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="grid w-xl grid-cols-2 gap-1">
                      {entry.children.map((child) => (
                        <li key={child.href}>
                          <NavigationMenuLink
                            closeOnClick
                            active={isChildMarked(entry, child, pathname)}
                            render={<Link href={child.href} />}
                            className="group/entry h-full items-start px-4 py-3"
                          >
                            <span>
                              <span className="group-hover/entry:text-brand block font-medium">
                                {child.label}
                              </span>
                              <span className="text-muted-foreground block text-sm">{child.description}</span>
                            </span>
                          </NavigationMenuLink>
                        </li>
                      ))}
                    </ul>
                  </NavigationMenuContent>
                </>
              ) : (
                <NavigationMenuLink
                  active={current}
                  render={<Link href={entry.href} />}
                  className={navigationMenuTriggerStyle()}
                >
                  {entry.label}
                </NavigationMenuLink>
              )}
            </NavigationMenuItem>
          )
        })}
      </NavigationMenuList>
    </NavigationMenu>
  )
}

/** The menu on a wide screen (research R5). */
export function DesktopNav(props: Props) {
  return <WithPathname render={(pathname) => <Sections {...props} pathname={pathname} />} />
}
