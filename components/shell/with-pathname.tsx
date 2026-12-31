'use client'

import { Suspense, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { isCurrent, type NavEntry } from '@/lib/navigation/site-nav'

/** The visitor's address, or null where the prerendered page cannot know it. */
export type Pathname = string | null
type Render = (pathname: Pathname) => ReactNode

function Resolved({ render }: { render: Render }) {
  return render(usePathname())
}

/**
 * Renders with the visitor's address. On a page whose address is not known when the site is built,
 * the prerendered HTML holds the version for `null` instead, so the page can still be built.
 */
export function WithPathname({ render }: { render: Render }) {
  return (
    <Suspense fallback={render(null)}>
      <Resolved render={render} />
    </Suspense>
  )
}

export const isMarked = (entry: NavEntry, pathname: Pathname) =>
  pathname !== null && isCurrent(entry, pathname)

/** A section's own page is current only on itself: below it, a sibling or the section is. */
export const isChildMarked = (section: NavEntry, child: NavEntry, pathname: Pathname) =>
  child.href === section.href ? pathname === child.href : isMarked(child, pathname)
