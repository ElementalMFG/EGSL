// The site menu: specs/002 data-model.md NavEntry.

import type { Tone } from '@/lib/design/tones'

type Page = { label: string; href: string }

/** A sub-entry. Its description has at most 80 characters. */
type SubEntry = Page & { description: string }

/**
 * A menu entry. A section lists its own page first among its sub-entries; that one is drawn as the gradient
 * panel, in the section's tone (neon when there is none).
 */
export type NavEntry = Page & { description?: string; tone?: Tone; children?: readonly SubEntry[] }

/** Only sections whose pages exist. A feature adds its entry in the same change as its page. */
export const siteNav: readonly NavEntry[] = [{ label: 'Contact', href: '/contact' }]

/** A sample menu for the reference pages only. Most of these pages do not exist. */
export const sampleNav: readonly NavEntry[] = [
  {
    label: 'Audio Equipment',
    href: '/equipment/audio',
    tone: 'audio',
    children: [
      { label: 'Audio Equipment', href: '/equipment/audio', description: 'Sample: all audio equipment' },
      { label: 'PA Systems', href: '/equipment/audio/pa-systems', description: 'Sample: PA systems' },
      { label: 'Microphones', href: '/equipment/audio/microphones', description: 'Sample: microphones' },
      { label: 'Mixers', href: '/equipment/audio/mixers', description: 'Sample: mixers' },
      { label: 'Speakers', href: '/equipment/audio/speakers', description: 'Sample: speakers' },
    ],
  },
  {
    label: 'Lighting Systems',
    href: '/equipment/lighting',
    tone: 'lighting',
    children: [
      { label: 'Lighting Systems', href: '/equipment/lighting', description: 'Sample: all lighting systems' },
      {
        label: 'LED Fixtures',
        href: '/equipment/lighting/led-fixtures',
        description: 'Sample: LED fixtures',
      },
      {
        label: 'Moving Heads',
        href: '/equipment/lighting/moving-heads',
        description: 'Sample: moving heads',
      },
      {
        label: 'Control Systems',
        href: '/equipment/lighting/control-systems',
        description: 'Sample: control systems',
      },
      {
        label: 'Special Effects',
        href: '/equipment/lighting/special-effects',
        description: 'Sample: special effects',
      },
    ],
  },
  {
    label: 'Stage & DJ',
    href: '/equipment/stage',
    tone: 'neon',
    children: [
      { label: 'Stage & DJ', href: '/equipment/stage', description: 'Sample: all stage and DJ equipment' },
      { label: 'Staging', href: '/equipment/stage/staging', description: 'Sample: staging' },
      { label: 'Rigging', href: '/equipment/stage/rigging', description: 'Sample: rigging' },
      {
        label: 'Curtains & Drapes',
        href: '/equipment/stage/curtains-and-drapes',
        description: 'Sample: curtains and drapes',
      },
    ],
  },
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
  {
    label: 'About',
    href: '/about',
    children: [
      { label: 'About', href: '/about', description: 'Sample: about the company' },
      { label: 'Projects', href: '/projects', description: 'Sample: projects' },
      { label: 'Brands', href: '/brands', description: 'Sample: brands' },
    ],
  },
  { label: 'Contact', href: '/contact' },
]

/** Whether the visitor is on or below this entry's page or one of its sub-entries. `/` is current only on the home page. */
export function isCurrent({ href, children }: NavEntry, pathname: string): boolean {
  return (
    pathname === href ||
    (href !== '/' && pathname.startsWith(`${href}/`)) ||
    (children?.some((child) => isCurrent(child, pathname)) ?? false)
  )
}
