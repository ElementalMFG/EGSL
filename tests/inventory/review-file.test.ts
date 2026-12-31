import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { COLUMNS, formatCsv, parseCsv } from '@/scripts/inventory/csv'
import { parseInventory, type ReviewRow } from '@/scripts/inventory/parse'
import { readSheet } from '@/scripts/inventory/xlsx'

// 001 Task 8 (User Story 2 scenarios 1, 2, 3, 5 and 6; SC-003, SC-004): the owner's real 2025 sheet.
// The expected values were read from the sheet with the Python standard library, not with this code.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SOURCE = `${ROOT}data/inventory/source/eg-2025-inventory.xlsx`
const REVIEW = `${ROOT}data/inventory/review.csv`

const sheet = () => readSheet(readFileSync(SOURCE))
const build = () => parseInventory(sheet())
const csvOf = (rows: ReviewRow[]) => formatCsv([COLUMNS, ...rows.map((row) => COLUMNS.map((c) => row[c]))])
const rowNamed = (name: string) => {
  const found = build().rows.filter((row) => row.name === name)
  expect(found).toHaveLength(1)
  return found[0]
}

const DEFAULTS = 'default:tracking;default:booking'

/** [sheet row, category, name, quantity, price in cents] for every item on the sheet. */
const ITEMS: [number, string, string, string, string][] = [
  [5, 'audio', 'Void Incubus Sub Triple 21" subwoofer', '4', '40000'],
  [6, 'audio', 'Void Hyperfold Quad 15" subwoofer', '4', '30000'],
  [6, 'audio', 'Void Stasys Xair Dual 18" subwoofer', '6', '25000'],
  [7, 'audio', 'Void Sub Vantage Quad 15" subwoofer', '2', '25000'],
  [8, 'audio', 'Void Stasys 118 Single 18" subwoofer', '2', '15000'],
  [9, 'audio', 'Void nexus XL Single 21" subwoofer', '10', '25000'],
  [9, 'audio', 'Void nexus Q quad 12" subwoofer', '2', '25000'],
  [10, 'audio', 'Void horn extention', '4', '20000'],
  [11, 'audio', 'Void Air Array Loudspeaker', '2', '55000'],
  [12, 'audio', 'Void Nexus 6 Loudspeaker', '2', '45000'],
  [12, 'audio', 'Void Air Motion Loudspeaker', '2', '20000'],
  [13, 'audio', 'Void Tri Motion Loudspeaker', '2', '25000'],
  [14, 'audio', 'Void Air Vantage Loudspeaker', '2', '15000'],
  [15, 'audio', 'Void Airten V3 Loudspeaker', '2', '15000'],
  [15, 'audio', 'Void Air8', '2', '10000'],
  [16, 'audio', 'Void Venu 212 V2', '1', '10000'],
  [17, 'audio', 'Void Bias Q2  Amplifier', '1', '7500'],
  [18, 'audio', 'Void Bias Q5 Amplifier', '13', '15000'],
  [18, 'audio', 'Void Bias Q1 Amplifier', '1', '5000'],
  [20, 'audio', 'QSC HPR122i stage monitor', '4', '5000'],
  [22, 'mixers', 'Midas M32', '1', '20000'],
  [23, 'mixers', 'Midas C32 rack', '1', '7500'],
  [23, 'mixers', 'Midas DL16', '1', '5000'],
  [24, 'mixers', 'Midas DL32', '1', ''],
  [25, 'mixers', 'Behringer x32 rack', '1', '7500'],
  [26, 'mixers', 'Behringer x32 producer', '1', '10000'],
  [26, 'mixers', 'Behringer S32', '1', '7500'],
  [28, 'microphones', 'Shure wireless', '2', '10000'],
  [29, 'microphones', 'ULP4 W/ SM58 wireless mic', '2', '10000'],
  [30, 'microphones', 'SM58', '6', '1000'],
  [31, 'microphones', 'SM57', '4', '1000'],
  [31, 'microphones', 'Audix drum mic set', '1', '10000'],
  [32, 'microphones', 'f10', '3', ''],
  [33, 'microphones', 'd6', '1', ''],
  [34, 'microphones', 'f12', '1', ''],
  [35, 'microphones', 'f15', '2', ''],
  [35, 'microphones', 'd1', '1', ''],
  [36, 'microphones', 'm422 cond. mic', '1', ''],
  [37, 'microphones', 'sm91 kick mic', '1', ''],
  [39, 'dj-gear', 'Pioneer CDJ 2000 NXS2', '4', '10000'],
  [40, 'dj-gear', 'Pioneer DJM 900 NXS2', '1', '10000'],
  [40, 'dj-gear', 'Pioneer CDJ 3000', '2', '12500'],
  [41, 'dj-gear', 'Pioneer DJM A9', '1', '15000'],
  [44, 'power-distribution', 'Motion Labs 200amp cam lock', '1', '35000'],
  [45, 'power-distribution', 'lex cam lock distro', '1', '10000'],
  [46, 'power-distribution', 'Spyder box 6x20amp', '1', '5000'],
  [46, 'power-distribution', '100 amp 3 phase power distro', '1', '20000'],
  [48, 'lighting', '230 watt Sharpy 7R beam', '28', '7500'],
  [49, 'lighting', 'NWTIIC 400 watt LED B/S/W Hybrid', '10', '10000'],
  [50, 'lighting', 'NWTIIC 19x15 watt 4 in 1 zoom wash', '10', '7500'],
  [51, 'lighting', 'NWTIIC  2x2 100 watt LED blinders', '8', '5000'],
  [51, 'lighting', 'NWTIIC 1000 watt Led strobe w/ pixel strip', '10', '4000'],
  [52, 'lighting', 'NWTIIC 18 watt RGBWA UV 6 in 1 LED wa', '16', '3500'],
  [53, 'lighting', 'AMDJ slim par', '20', '1000'],
  [54, 'lighting', 'Volux Farris Blade IP65', '24', '10000'],
  [54, 'lighting', 'Volux Phantra 7x60w beamwash', '24', '10000'],
  [55, 'lighting', 'Volux hydrop', '46', '2500'],
  [56, 'lighting', 'Chauvet FX-B', '30', '12500'],
  [57, 'lighting', 'elation dart 360', '16', '10000'],
  [57, 'lighting', 'GrandMa 2 light', '1', '60000'],
  [60, 'video-wall', 'DVS Vizra 3 IP 500mm x 1000mm (cuvable', '150', '10000'],
  [62, 'video-wall', 'Novastar VX1000 processor', '1', '10000'],
  [62, 'video-wall', 'Novastar VX600 processor', '1', '9000'],
  [66, 'projectors', 'Panisonic DW10000U projector', '5', '30000'],
  [66, 'projectors', 'Panisonic PJD7828HDL', '4', '4000'],
  [69, 'truss', "Tomcat 10' black segment", '10', '3500'],
  [70, 'truss', "Applied Industries 8' black segment", '2', '3000'],
  [71, 'truss', "Applied Industries 6' segment", '2', '2500'],
  [71, 'truss', 'Applied Industries 5 way corner block', '6', '1500'],
  [72, 'truss', 'Tomcat 36" base plate', '8', '3500'],
  [73, 'truss', '30 Degree angle block', '2', '1500'],
  [76, 'truss', "Global Truss 8' segment", '4', '2000'],
  [77, 'truss', "Global Truss 7.5' segment", '2', '1500'],
  [77, 'truss', "Global Truss 3.5' segment", '4', '1000'],
  [78, 'truss', '36" aluminum base plate', '4', '2000'],
  [79, 'truss', '24" steel base plate', '4', '1000'],
  [80, 'truss', 'Truss ladder segment', '28', '1500'],
  [80, 'truss', 'Truss ladder cart', '2', '10000'],
  [82, 'domes', "44' domeguys w/ cover", '1', '700000'],
  [83, 'domes', 'W/ 360° projections', '', '1500000'],
  [86, 'lasers', 'Slick lasers 4 watt', '4', '20000'],
  [87, 'lasers', 'Slick Lasers 5 watt', '2', '25000'],
  [88, 'lasers', 'Slick Lasers 15 watt', '8', '50000'],
  [88, 'lasers', 'Slick Lasers 30 watt', '10', '100000'],
  [90, 'hazers', 'Amhaze whisper', '1', '5000'],
  [91, 'hazers', 'amhaze II', '1', '5000'],
  [92, 'hazers', 'radiance', '4', '16000'],
  [94, 'lifts', 'T-180 crank stand 440lb limit', '2', '20000'],
  [95, 'lifts', 'ProX XTF-FT6033 (728 LB limit)', '2', '35000'],
  [97, 'projection-stages', 'Cosmic Butterfly stage', '1', '250000'],
  [98, 'projection-stages', 'GeoCrystal stage', '1', '250000'],
  [99, 'projection-stages', 'Sacred Plains stage', '1', '250000'],
  [101, 'cryo', 'Club Cannon MK2  micro', '4', '15000'],
  [102, 'cryo', 'Club Cannon big red button', '1', '10000'],
]

const COUNTS = {
  audio: 20,
  mixers: 7,
  microphones: 12,
  'dj-gear': 4,
  'power-distribution': 4,
  lighting: 13,
  'video-wall': 3,
  projectors: 2,
  truss: 13,
  domes: 2,
  lasers: 4,
  hazers: 3,
  lifts: 2,
  'projection-stages': 3,
  cryo: 2,
}

const STANDALONE_HEADINGS = [
  'Audio',
  'Mixers/sound boards',
  'DJ Gear',
  'Power distrobution',
  'Projectors',
  'Truss\n(bolt)',
  '(pin)',
  'Lasers',
  'Lifts',
  'Cryo',
]

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

describe('the 2025 inventory sheet', () => {
  it('has 100 text lines below the standalone headings', () => {
    const lines = sheet()
      .map((row) => row.cells.A)
      .filter((a): a is string => a !== undefined && a !== 'ITEM' && !STANDALONE_HEADINGS.includes(a))
      .flatMap((a) => a.split('\n'))

    expect(lines).toHaveLength(100)
  })

  it('becomes 94 item rows and 6 embedded headings', () => {
    const { rows, embeddedHeadings } = build()

    expect(rows).toHaveLength(94)
    expect(embeddedHeadings).toEqual([
      { row: 28, text: 'Mics' },
      { row: 48, text: 'Lighting' },
      { row: 59, text: 'Video Wall' },
      { row: 82, text: 'Dome' },
      { row: 90, text: 'Hazers' },
      { row: 97, text: 'Projection stages' },
    ])
  })

  it('has the category counts of the sheet', () => {
    const counts: Record<string, number> = {}
    for (const row of build().rows) counts[row.category] = (counts[row.category] ?? 0) + 1

    expect(counts).toEqual(COUNTS)
  })

  it('has every item with its own name, category, quantity and price, and nothing else', () => {
    const actual = build().rows.map((r) =>
      [r.source_row, r.category, r.name, r.quantity, r.price_cents].join(' | '),
    )

    expect(actual.sort(byText)).toEqual(ITEMS.map((item) => item.join(' | ')).sort(byText))
  })

  it.each([
    ['SM58', { category: 'microphones', tracking: 'pooled', quantity: '6', price_cents: '1000' }],
    [
      '230 watt Sharpy 7R beam',
      { category: 'lighting', quantity: '28', price_cents: '7500', flags: DEFAULTS },
    ],
    [
      'Midas DL32',
      { category: 'mixers', quantity: '1', price_cents: '', flags: `no-price;repair;${DEFAULTS}` },
    ],
    [
      'W/ 360° projections',
      {
        category: 'domes',
        quantity: '',
        price_cents: '1500000',
        booking_mode: 'quote_only',
        flags: `no-quantity;package;${DEFAULTS}`,
      },
    ],
    ['f15', { category: 'microphones', quantity: '2', price_cents: '', flags: `no-price;${DEFAULTS}` }],
    ['d1', { category: 'microphones', quantity: '1', price_cents: '', flags: `no-price;${DEFAULTS}` }],
  ])('reads %s as the sheet says', (name, expected) => {
    expect(rowNamed(name)).toMatchObject(expected)
  })

  it('flags exactly the rows that need the owner', () => {
    const flagged = (flag: string) =>
      build()
        .rows.filter((row) => row.flags.split(';').includes(flag))
        .map((row) => row.name)
        .sort(byText)

    expect(flagged('no-price')).toEqual(
      ['Midas DL32', 'd1', 'd6', 'f10', 'f12', 'f15', 'm422 cond. mic', 'sm91 kick mic'].sort(byText),
    )
    expect(flagged('repair')).toEqual(['Midas DL32'])
    expect(flagged('no-quantity')).toEqual(['W/ 360° projections'])
    expect(flagged('package')).toEqual(['W/ 360° projections'])
    expect(flagged('split-mismatch')).toEqual([])
    expect(flagged('misspelling?')).toEqual(
      [
        'DVS Vizra 3 IP 500mm x 1000mm (cuvable',
        'Panisonic DW10000U projector',
        'Panisonic PJD7828HDL',
        'Void horn extention',
      ].sort(byText),
    )
    expect(flagged('default:tracking')).toHaveLength(94)
    expect(flagged('default:booking')).toHaveLength(94)
  })

  it('defaults the restricted categories to quote-only and the high-value ones to serialized', () => {
    const { rows } = build()

    expect(rows.filter((r) => r.booking_mode === 'quote_only')).toHaveLength(26)
    expect(rows.filter((r) => r.tracking === 'serialized')).toHaveLength(17)
  })

  it('prices per day exactly the rows that have a price', () => {
    for (const row of build().rows) {
      expect(row.price_period).toBe(row.price_cents === '' ? '' : 'day')
      expect(row.needs_photo).toBe('true')
    }
  })

  it('is sorted by category then name, with unique keys', () => {
    const { rows } = build()
    const sorted = [...rows].sort((a, b) => byText(a.category, b.category) || byText(a.name, b.name))

    expect(rows).toEqual(sorted)
    expect(new Set(rows.map((row) => row.import_key)).size).toBe(94)
    for (const row of rows) expect(row.import_key).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  })
})

describe('the committed review file', () => {
  it('equals a fresh build of the committed sheet', () => {
    expect(readFileSync(REVIEW, 'utf8')).toBe(csvOf(build().rows))
  })

  it('has the header row and 94 rows', () => {
    const [header, ...rows] = parseCsv(readFileSync(REVIEW, 'utf8'))

    expect(header).toEqual([...COLUMNS])
    expect(rows).toHaveLength(94)
  })

  // Written to a temporary folder: the committed file is never touched, even if this run is cut short.
  it('is what build-review.ts writes, byte for byte', () => {
    const folder = mkdtempSync(join(tmpdir(), 'review-file-'))
    try {
      const output = join(folder, 'review.csv')
      execFileSync(process.execPath, ['scripts/inventory/build-review.ts', '--output', output], {
        cwd: ROOT,
        stdio: 'pipe',
      })

      expect(readFileSync(output, 'utf8')).toBe(readFileSync(REVIEW, 'utf8'))
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, 30_000)
})
