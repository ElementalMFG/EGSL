// The site menu: specs/002 data-model.md NavEntry.

type Page = { label: string; href: string }

/** A sub-entry. Its description has at most 80 characters. */
type SubEntry = Page & { description: string }

/** A menu entry. A section lists its own page first among its sub-entries. */
export type NavEntry = Page & { description?: string; children?: readonly SubEntry[] }

/** Only sections whose pages exist. A feature adds its entry in the same change as its page. */
export const siteNav: readonly NavEntry[] = [{ label: 'Contact', href: '/contact' }]

/** A sample menu for the reference pages only. Most of these pages do not exist. */
export const sampleNav: readonly NavEntry[] = [
  { label: 'Equipment', href: '/equipment' },
  {
    label: 'Services',
    href: '/services',
    children: [
      { label: 'Services', href: '/services', description: 'Sample: all services' },
      { label: 'Events', href: '/services/events', description: 'Sample: events' },
      { label: 'Structures', href: '/services/structures', description: 'Sample: structures' },
      { label: 'Domes', href: '/services/domes', description: 'Sample: domes' },
      {
        label: 'Art installations',
        href: '/services/art-installations',
        description: 'Sample: art installations',
      },
      { label: 'Production', href: '/services/production', description: 'Sample: production' },
    ],
  },
  { label: 'Projects', href: '/projects' },
  { label: 'Brands', href: '/brands' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
]

/** Whether the visitor is on this entry's page or below it. `/` is current only on the home page. */
export function isCurrent({ href }: NavEntry, pathname: string): boolean {
  return pathname === href || (href !== '/' && pathname.startsWith(`${href}/`))
}
