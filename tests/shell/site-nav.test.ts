import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { TONES } from '@/lib/design/tones'
import { isCurrent, sampleNav, siteNav, type NavEntry } from '@/lib/navigation/site-nav'

// specs/002-design-system-and-shell/data-model.md NavEntry (T012, T045, FR-003).

const APP = fileURLToPath(new URL('../../app', import.meta.url))

const addresses = (nav: readonly NavEntry[]) =>
  nav.flatMap((entry) => [entry.href, ...(entry.children ?? []).map((child) => child.href)])

/** The addresses in a menu, sub-entries included, that have no page file under `root`. */
const withoutPage = (nav: readonly NavEntry[], root: string) =>
  addresses(nav).filter((href) => !existsSync(join(root, href, 'page.tsx')))

describe('isCurrent', () => {
  const about: NavEntry = { label: 'About', href: '/about' }
  const home: NavEntry = { label: 'Home', href: '/' }

  it.each([
    ['/about', true],
    ['/about/team', true],
    ['/about/team/sample', true],
    ['/about-us', false],
    ['/', false],
    ['/contact', false],
    ['/services/about', false],
  ])('for /about on %s is %s', (pathname, current) => {
    expect(isCurrent(about, pathname)).toBe(current)
  })

  it.each([
    ['/', true],
    ['/about', false],
  ])('for / on %s is %s', (pathname, current) => {
    expect(isCurrent(home, pathname)).toBe(current)
  })

  // The wide menu shows only the section's name while its drop-down is closed.
  it.each([
    ['/about', true],
    ['/projects', true],
    ['/projects/sample', true],
    ['/projects-old', false],
    ['/contact', false],
  ])('for a section with a page at another address, on %s is %s', (pathname, current) => {
    const section: NavEntry = {
      label: 'About',
      href: '/about',
      children: [
        { label: 'About', href: '/about', description: 'Sample description' },
        { label: 'Projects', href: '/projects', description: 'Sample description' },
      ],
    }
    expect(isCurrent(section, pathname)).toBe(current)
  })
})

describe.each([
  ['siteNav', siteNav],
  ['sampleNav', sampleNav],
])('%s', (_name, nav) => {
  const sections = nav.filter((entry) => entry.children)
  const subEntries = sections.flatMap((entry) => entry.children ?? [])

  it('names every entry and gives it a path on this site', () => {
    for (const entry of [...nav, ...subEntries]) {
      expect(entry.label.trim()).not.toBe('')
      // Without a query: the current section is found by its path alone.
      expect(entry.href).toMatch(/^\/(?!\/)[^?#]*$/)
    }
  })

  it('describes every sub-entry in at most 80 characters', () => {
    for (const { label, description } of subEntries) {
      expect(description?.trim(), label).toBeTruthy()
      expect(description?.length, label).toBeLessThanOrEqual(80)
    }
  })

  it("lists the section's own page first among its sub-entries", () => {
    for (const section of sections) {
      expect(section.children?.[0]?.href, section.label).toBe(section.href)
    }
  })

  it('goes one level deep', () => {
    for (const entry of subEntries) expect(entry, entry.label).not.toHaveProperty('children')
  })

  it('gives every entry a name and an address of its own', () => {
    const pages = nav.flatMap((entry): readonly NavEntry[] => entry.children ?? [entry])
    for (const values of [pages.map(({ label }) => label), pages.map(({ href }) => href)]) {
      expect(values).toEqual([...new Set(values)])
    }
  })

  it('has exactly one current entry on each of its pages', () => {
    for (const entry of nav) {
      for (const { href } of entry.children ?? [entry]) {
        const current = nav.filter((one) => isCurrent(one, href)).map(({ label }) => label)
        expect(current, href).toEqual([entry.label])
      }
    }
  })

  it('names only tones that exist', () => {
    for (const entry of nav) {
      expect([undefined, ...Object.keys(TONES)], entry.label).toContain(Reflect.get(entry, 'tone'))
    }
  })
})

describe('sampleNav', () => {
  const SECTIONS = {
    'Audio Equipment': ['PA Systems', 'Microphones', 'Mixers', 'Speakers'],
    'Lighting Systems': ['LED Fixtures', 'Moving Heads', 'Control Systems', 'Special Effects'],
    'Stage & DJ': ['Staging', 'Rigging', 'Curtains & Drapes'],
    Services: ['Events', 'Structures', 'Domes', 'Art installations', 'Production'],
    About: ['Projects', 'Brands'],
  }

  it('holds the sections of FR-003, in order', () => {
    expect(sampleNav.map((entry) => entry.label)).toEqual([...Object.keys(SECTIONS), 'Contact'])
  })

  it.each(Object.entries(SECTIONS))("%s has its own page and the original's entries", (label, entries) => {
    const section = sampleNav.find((entry) => entry.label === label)
    // The first one is the panel, which carries the section's name.
    expect(section?.children?.map((entry) => entry.label)).toEqual([label, ...entries])
  })

  it.each([
    ['Audio Equipment', 'audio'],
    ['Lighting Systems', 'lighting'],
  ])('%s has the %s tone', (label, tone) => {
    expect(sampleNav.find((entry) => entry.label === label)).toHaveProperty('tone', tone)
  })

  it.each(['Stage & DJ', 'Services', 'About'])('%s is neon, named or by default', (label) => {
    const section = sampleNav.find((entry) => entry.label === label)
    expect(section).toBeDefined()
    expect([undefined, 'neon']).toContain(Reflect.get(section ?? {}, 'tone'))
  })

  it('says of every sub-entry that it is a sample', () => {
    for (const { label, description } of sampleNav.flatMap((entry) => entry.children ?? [])) {
      expect(description, label).toMatch(/^Sample: /)
    }
  })
})

describe('the pages behind siteNav', () => {
  it('all exist under app/(site)', () => {
    expect(withoutPage(siteNav, join(APP, '(site)'))).toEqual([])
  })

  // siteNav starts empty, so the check is proved on made-up entries. /design has a page under app/.
  it('would be reported if one were missing', () => {
    const madeUp: NavEntry[] = [
      { label: 'Sample', href: '/no-such-page' },
      {
        label: 'Design',
        href: '/design',
        children: [
          { label: 'All of it', href: '/design', description: 'Sample description' },
          { label: 'Missing', href: '/design/no-such-page', description: 'Sample description' },
        ],
      },
    ]
    expect(withoutPage(madeUp, APP)).toEqual(['/no-such-page', '/design/no-such-page'])
  })
})
