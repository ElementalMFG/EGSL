import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { isCurrent, sampleNav, siteNav, type NavEntry } from '@/lib/navigation/site-nav'

// specs/002-design-system-and-shell/data-model.md NavEntry (T012, FR-003).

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
      expect(entry.href).toMatch(/^\/(?!\/)/)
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
})

describe('sampleNav', () => {
  it('holds the sections of FR-003, in order', () => {
    expect(sampleNav.map((entry) => entry.label)).toEqual([
      'Equipment',
      'Services',
      'Projects',
      'Brands',
      'About',
      'Contact',
    ])
  })

  it('has the five sub-entries under Services only, after its own page', () => {
    const sections = sampleNav.filter((entry) => entry.children)
    expect(sections.map((entry) => entry.label)).toEqual(['Services'])
    expect(sections[0]?.children?.slice(1).map((entry) => entry.label)).toEqual([
      'Events',
      'Structures',
      'Domes',
      'Art installations',
      'Production',
    ])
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
