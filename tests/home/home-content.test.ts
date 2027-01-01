import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { homeContent } from '@/lib/content/home'
import type { EquipmentType } from '@/lib/design/equipment-type'
import { read, ROOT } from '../design/css'
import { claimsIn } from './old-claims'

// specs/002-design-system-and-shell/data-model.md HomeContent (T048, FR-017, SC-012, constitution VIII).

interface HomeContent {
  facts: readonly string[]
  stats: readonly { label: string; value: string | number | null }[]
  tiles: readonly { type: EquipmentType; href?: string }[]
  /** `text` is left out while the owner has confirmed none. */
  services: readonly { title: string; text?: string; href?: string }[]
}
const content: HomeContent = homeContent

/** The services as business-facts.md words them; its "Stage, Dome and Equipment Rentals" are three. */
const CONFIRMED_SERVICES = [
  'Events Production',
  'Event Management',
  'Sound & Lighting',
  'Stage Design',
  'Stage Rentals',
  'Dome Rentals',
  'Equipment Rentals',
  'Art Installations',
]
const plain = (text: string) => text.replace(/[\s>*]+/g, ' ').toLowerCase()
const FACTS = plain(read('docs/rebuild/business-facts.md'))

describe('the content of the home page', () => {
  it('names four different services of the business as short facts', () => {
    expect(new Set(content.facts).size).toBe(4)
    expect(content.facts).toHaveLength(4)
    expect(content.facts.filter((fact) => !CONFIRMED_SERVICES.includes(fact))).toEqual([])
  })

  it('has four number tiles that wait for the owner (O12)', () => {
    expect(content.stats).toHaveLength(4)
    expect(new Set(content.stats.map(({ label }) => label.trim())).size).toBe(4)
    expect(content.stats.filter(({ label }) => !label.trim())).toEqual([])
    // A number goes in here only together with the owner's answer to O12.
    expect(content.stats.map(({ value }) => value)).toEqual([null, null, null, null])
  })

  it("has the original's six equipment tiles, in its order", () => {
    expect(content.tiles.map(({ type }) => type)).toEqual([
      'audio',
      'lighting',
      'staging',
      'video',
      'effects',
      'rigging',
    ])
  })

  it('has three services, described only in the words of business-facts.md', () => {
    expect(content.services.map(({ title }) => title)).toEqual([
      'Equipment Rentals',
      'Art Installations',
      'Event Production',
    ])
    for (const { title, text } of content.services) {
      if (text === undefined) continue
      expect(text.trim(), title).not.toBe('')
      expect(FACTS, title).toContain(plain(text).trim())
    }
  })

  it('leads only to pages that exist', () => {
    const addresses = [...content.tiles, ...content.services].flatMap(({ href }) => href ?? [])
    const missing = addresses.filter(
      (href) => !href.startsWith('/') || !existsSync(join(ROOT, 'app/(site)', href, 'page.tsx')),
    )
    expect(missing).toEqual([])
  })

  it('has none of the old claims', () => {
    expect(claimsIn(JSON.stringify(content))).toEqual([])
  })
})
