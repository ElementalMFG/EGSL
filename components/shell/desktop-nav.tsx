'use client'

import { useRef } from 'react'
import Link from 'next/link'
import { cn } from 'cn'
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
import { TONES, type Tone } from '@/lib/design/tones'
import type { NavEntry } from '@/lib/navigation/site-nav'

/** The original's black pill behind each section, close enough together for a full row at 1280 pixels. */
const PILL =
  'bg-background h-10 min-h-0 w-auto shrink gap-0.5 px-1.5 text-sm whitespace-normal transition-colors focus-visible:z-10 after:inset-x-1.5 min-[90rem]:px-2 min-[90rem]:after:inset-x-2'

/** What a section and its entries light up in when they are pointed at. */
const LIT: Record<Tone, { name: string; entry: string }> = {
  neon: { name: 'hover:text-neon-green', entry: 'hover:bg-neon-green/10' },
  audio: { name: 'hover:text-neon-purple-text', entry: 'hover:bg-neon-purple/20' },
  lighting: { name: 'hover:text-neon-orange', entry: 'hover:bg-neon-orange/10' },
}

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
      <NavigationMenuList className="gap-0.5">
        {nav.map((entry) => {
          const current = isMarked(entry, pathname)
          const tone = entry.tone ?? 'neon'
          return (
            <NavigationMenuItem key={entry.href}>
              {entry.children ? (
                <>
                  <NavigationMenuTrigger
                    aria-current={current || undefined}
                    data-active={current || undefined}
                    className={cn(PILL, LIT[tone].name)}
                  >
                    {entry.label}
                  </NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="grid grid-cols-[15rem_18rem] gap-x-3 gap-y-1 p-2">
                      {entry.children.map((child, i) =>
                        i === 0 ? (
                          // The section's own page: the original's gradient panel, beside all its entries.
                          <li key={child.href} style={{ gridRow: `span ${entry.children!.length - 1 || 1}` }}>
                            <NavigationMenuLink
                              closeOnClick
                              active={isChildMarked(entry, child, pathname)}
                              render={<Link href={child.href} />}
                              className={cn(
                                TONES[tone].fill,
                                'group/panel text-primary-foreground data-active:text-primary-foreground h-full min-h-48 flex-col items-start justify-end gap-2 rounded-md border border-transparent bg-origin-border p-5 outline-offset-2',
                              )}
                            >
                              <span className="text-2xl font-bold underline-offset-4 group-hover/panel:underline">
                                {child.label}
                              </span>
                              <span className="text-sm">{child.description}</span>
                            </NavigationMenuLink>
                          </li>
                        ) : (
                          <li key={child.href}>
                            <NavigationMenuLink
                              closeOnClick
                              active={isChildMarked(entry, child, pathname)}
                              render={<Link href={child.href} />}
                              className={cn('h-full items-start px-3 transition-colors', LIT[tone].entry)}
                            >
                              <span>
                                <span className="block font-medium">{child.label}</span>
                                <span className="text-muted-foreground block text-sm">
                                  {child.description}
                                </span>
                              </span>
                            </NavigationMenuLink>
                          </li>
                        ),
                      )}
                    </ul>
                  </NavigationMenuContent>
                </>
              ) : (
                <NavigationMenuLink
                  active={current}
                  render={<Link href={entry.href} />}
                  className={cn(navigationMenuTriggerStyle(), PILL, LIT[tone].name)}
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
