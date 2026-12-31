import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { COLUMNS, formatCsv, parseCsv } from '@/scripts/inventory/csv'
import { parseInventory, priceToCents, type ReviewRow } from '@/scripts/inventory/parse'
import type { SheetRow } from '@/scripts/inventory/xlsx'

// 001 Task 8 (FR-009, FR-011, User Story 2, contracts/inventory-review-csv.md, research R6).
// A ReviewRow holds every column as the text of its CSV cell ('' when empty).

/** One sheet row: item cell, quantity cell, price cell. An omitted cell is absent. */
function sheetRow(row: number, a: string, b?: string, c?: string): SheetRow {
  const cells: Record<string, string> = { A: a }
  if (b !== undefined) cells.B = b
  if (c !== undefined) cells.C = c
  return { row, cells }
}

const parse = (...rows: SheetRow[]) => parseInventory(rows).rows
const flagsOf = (row: ReviewRow | undefined) => (row ? row.flags.split(';') : [])
const csvOf = (rows: ReviewRow[]) => formatCsv([COLUMNS, ...rows.map((row) => COLUMNS.map((c) => row[c]))])
const named = (rows: ReviewRow[], name: string) => rows.find((row) => row.name === name)

const DEFAULTS = 'default:tracking;default:booking'
const KEY = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe('CSV', () => {
  it('has the columns of the contract, in order', () => {
    expect([...COLUMNS]).toEqual([
      'import_key',
      'category',
      'name',
      'quantity',
      'price_cents',
      'price_period',
      'tracking',
      'booking_mode',
      'needs_photo',
      'flags',
      'source_row',
    ])
  })

  it('writes RFC 4180 with \\n line endings, quoting only the fields that need it', () => {
    expect(
      formatCsv([
        ['plain text', 'a,b', 'say "hi"', 'two\nlines', 'cr\rhere', ''],
        ['Tomcat 10\' 36"', 'x', '', '', '', ''],
      ]),
    ).toBe('plain text,"a,b","say ""hi""","two\nlines","cr\rhere",\n"Tomcat 10\' 36""",x,,,,\n')
  })

  it('reads quoted fields, empty fields and CRLF files', () => {
    expect(parseCsv('a,"b,c","d""e",\n"f\ng",h,,\n')).toEqual([
      ['a', 'b,c', 'd"e', ''],
      ['f\ng', 'h', '', ''],
    ])
    expect(parseCsv('a,b\r\nc,d\r\n')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
  })

  it('round-trips any table', async () => {
    const field = fc
      .array(fc.constantFrom('a', ' ', ',', '"', '\n', '\r', ';', '°'), { maxLength: 6 })
      .map((chars) => chars.join(''))
    const table = fc
      .integer({ min: 2, max: 5 })
      .chain((width) =>
        fc.array(fc.array(field, { minLength: width, maxLength: width }), { minLength: 1, maxLength: 5 }),
      )

    await fc.assert(
      fc.property(table, (rows) => {
        expect(parseCsv(formatCsv(rows))).toEqual(rows)
      }),
    )
  })
})

describe('priceToCents', () => {
  it.each([
    ['12.29', 1229],
    ['400', 40000],
    ['0.1', 10],
    ['0.29', 29],
    ['1.15', 115],
    ['7000', 700000],
    ['0', 0],
  ])('reads %s as %i cents', (raw, cents) => {
    expect(priceToCents(raw)).toBe(cents)
  })

  it.each(['repair', '1.234', '', '-5', 'PRICE', '12abc', '1e3', '10\n20'])('refuses %j', (raw) => {
    expect(priceToCents(raw)).toBeNull()
  })

  it('is exact for every whole-cent amount and never negative', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000_000 }), (cents) => {
        const raw = `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`
        expect(priceToCents(raw)).toBe(cents)
      }),
    )
  })
})

describe('parseInventory: splitting and flags', () => {
  it('writes a clean row with every column filled', () => {
    const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, 'Void Sub', '4', '400'))

    expect(row).toEqual({
      import_key: expect.stringMatching(KEY),
      category: 'audio',
      name: 'Void Sub',
      quantity: '4',
      price_cents: '40000',
      price_period: 'day',
      tracking: 'pooled',
      booking_mode: 'self_serve',
      needs_photo: 'true',
      flags: DEFAULTS,
      source_row: '5',
    })
  })

  it('drops the column header row', () => {
    const rows = parse(
      sheetRow(3, 'ITEM', 'QTY', 'PRICE'),
      sheetRow(4, 'Audio'),
      sheetRow(5, 'Sub', '1', '1'),
    )

    expect(rows.map((row) => row.name)).toEqual(['Sub'])
  })

  it('splits a cell of two names against their quantity and price lines', () => {
    const rows = parse(sheetRow(4, 'Audio'), sheetRow(6, 'Quad\nDual', '4\n6', '300\n250'))

    expect(rows.map((r) => [r.name, r.quantity, r.price_cents, r.source_row])).toEqual([
      ['Dual', '6', '25000', '6'],
      ['Quad', '4', '30000', '6'],
    ])
  })

  it('trims names at the ends only', () => {
    const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, '  Void Bias Q2  Amplifier ', '1', '75'))

    expect(row?.name).toBe('Void Bias Q2  Amplifier')
  })

  it.each([
    ['fewer quantities than names', 'One\nTwo', '1', '10\n20'],
    ['more quantities than names', 'One\nTwo', '1\n2\n3', '10\n20'],
    ['fewer prices than names', 'One\nTwo', '1\n2', '10'],
    ['more prices than names', 'One\nTwo', '1\n2', '10\n20\n30'],
    ['two quantities for one name', 'One', '1\n2', '10'],
  ])('flags split-mismatch and guesses nothing: %s', (_case, names, quantities, prices) => {
    const rows = parse(sheetRow(4, 'Audio'), sheetRow(5, names, quantities, prices))

    expect(rows.map((r) => r.name)).toEqual(names.split('\n'))
    for (const row of rows) {
      expect(row).toMatchObject({ quantity: '', price_cents: '', price_period: '', source_row: '5' })
      expect(flagsOf(row)).toContain('split-mismatch')
      expect(flagsOf(row)).not.toContain('package')
    }
  })

  it('treats an empty price cell beside two quantities as no-price, not a mismatch', () => {
    const rows = parse(sheetRow(21, 'Mixers/sound boards'), sheetRow(35, 'f15\nd1', '2\n1'))

    expect(rows.map((r) => [r.name, r.quantity, r.price_cents, r.price_period, r.flags])).toEqual([
      ['d1', '1', '', '', `no-price;${DEFAULTS}`],
      ['f15', '2', '', '', `no-price;${DEFAULTS}`],
    ])
  })

  it('flags "repair" in the price cell as repair and no-price', () => {
    const [row] = parse(sheetRow(21, 'Mixers/sound boards'), sheetRow(24, 'Midas DL32', '1', 'repair'))

    expect(row).toMatchObject({
      quantity: '1',
      price_cents: '',
      price_period: '',
      flags: `no-price;repair;${DEFAULTS}`,
    })
  })

  it('flags another non-numeric price as no-price only', () => {
    const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, 'Sub', '1', 'call us'))

    expect(row).toMatchObject({ price_cents: '', price_period: '', flags: `no-price;${DEFAULTS}` })
  })

  it('flags a price with no quantity as a package with no quantity', () => {
    const [, row] = parse(
      sheetRow(81, 'Lasers'),
      sheetRow(82, "Dome\n44' dome", '1', '7000'),
      sheetRow(83, 'W/ 360° projections', undefined, '15000'),
    )

    expect(row).toMatchObject({
      category: 'domes',
      quantity: '',
      price_cents: '1500000',
      price_period: 'day',
      booking_mode: 'quote_only',
      flags: `no-quantity;package;${DEFAULTS}`,
    })
  })

  it('keeps an unknown line with neither quantity nor price as a flagged item, not a package', () => {
    const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, 'Mystery box'))

    expect(row).toMatchObject({
      category: 'audio',
      name: 'Mystery box',
      quantity: '',
      price_cents: '',
      flags: `no-price;no-quantity;${DEFAULTS}`,
    })
  })

  it('never invents a quantity from text that is not a whole number', () => {
    for (const quantity of ['a few', '1.5', '-2']) {
      const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, 'Sub', quantity, '10'))

      expect(row?.quantity).toBe('')
      expect(flagsOf(row)).toContain('no-quantity')
    }
  })

  it.each(['Void horn extention', 'Vizra (cuvable', 'Panisonic PJD7828HDL'])(
    'flags the misspelling in "%s" without correcting it',
    (name) => {
      const [row] = parse(sheetRow(4, 'Audio'), sheetRow(5, name, '1', '10'))

      expect(row).toMatchObject({ name, flags: `${DEFAULTS};misspelling?` })
    },
  )

  it('lists several flags in one fixed order', () => {
    const [row] = parse(sheetRow(65, 'Projectors'), sheetRow(66, 'Panisonic X', '1', 'repair'))

    expect(row?.flags).toBe(`no-price;repair;${DEFAULTS};misspelling?`)
  })
})

describe('parseInventory: headings', () => {
  it.each([
    ['Audio', 'audio'],
    ['Mixers/sound boards', 'mixers'],
    ['DJ Gear', 'dj-gear'],
    ['Power distrobution', 'power-distribution'],
    ['Projectors', 'projectors'],
    ['Truss\n(bolt)', 'truss'],
    ['(pin)', 'truss'],
    ['Lasers', 'lasers'],
    ['Lifts', 'lifts'],
    ['Cryo', 'cryo'],
  ])('takes the category from the standalone heading %j', (heading, category) => {
    // 'Video Wall' first, so that the heading under test has to change the category.
    const result = parseInventory([
      sheetRow(1, 'Video Wall', 'QTY', 'PRICE'),
      sheetRow(2, heading),
      sheetRow(3, 'Thing', '1', '10'),
    ])

    expect(result.rows.map((r) => [r.name, r.category])).toEqual([['Thing', category]])
    expect(result.embeddedHeadings.map((h) => h.text)).toEqual(['Video Wall'])
  })

  it.each([
    ['Mics', 'microphones'],
    ['Lighting', 'lighting'],
    ['Video Wall', 'video-wall'],
    ['Dome', 'domes'],
    ['Hazers', 'hazers'],
    ['Projection stages', 'projection-stages'],
  ])('takes the category from %j typed as the first line of an item cell', (heading, category) => {
    const result = parseInventory([
      sheetRow(4, 'Audio'),
      sheetRow(28, `${heading}\nFirst`, '2', '100'),
      sheetRow(29, 'Second', '3', '50'),
    ])

    expect(result.rows.map((r) => [r.name, r.category, r.quantity, r.price_cents, r.flags])).toEqual([
      ['First', category, '2', '10000', DEFAULTS],
      ['Second', category, '3', '5000', DEFAULTS],
    ])
    expect(result.embeddedHeadings).toEqual([{ row: 28, text: heading }])
  })

  it('drops the QTY and PRICE lines that come with a heading', () => {
    const result = parseInventory([sheetRow(48, 'Lighting\nSharpy', 'QTY\n28', 'PRICE\n75')])

    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]).toMatchObject({
      name: 'Sharpy',
      category: 'lighting',
      quantity: '28',
      price_cents: '7500',
      flags: DEFAULTS,
    })
  })

  it('makes no item from a heading alone beside QTY and PRICE', () => {
    expect(parseInventory([sheetRow(59, 'Video Wall', 'QTY', 'PRICE')])).toEqual({
      rows: [],
      embeddedHeadings: [{ row: 59, text: 'Video Wall' }],
    })
  })
})

describe('parseInventory: defaults (research R6)', () => {
  it.each([
    ['Audio', 'pooled', 'self_serve'],
    ['Mixers/sound boards', 'serialized', 'self_serve'],
    ['Mics\nx', 'pooled', 'self_serve'],
    ['DJ Gear', 'pooled', 'self_serve'],
    ['Power distrobution', 'pooled', 'self_serve'],
    ['Lighting\nx', 'pooled', 'self_serve'],
    ['Video Wall\nx', 'pooled', 'self_serve'],
    ['Projectors', 'serialized', 'self_serve'],
    ['Truss\n(bolt)', 'pooled', 'quote_only'],
    ['(pin)', 'pooled', 'quote_only'],
    ['Dome\nx', 'serialized', 'quote_only'],
    ['Lasers', 'serialized', 'quote_only'],
    ['Hazers\nx', 'pooled', 'self_serve'],
    ['Lifts', 'serialized', 'quote_only'],
    ['Projection stages\nx', 'pooled', 'quote_only'],
    ['Cryo', 'pooled', 'quote_only'],
  ])('under %j defaults to %s and %s, and says so in the flags', (heading, tracking, bookingMode) => {
    // An embedded heading brings its own first item (x); a standalone one needs none.
    const embedded = heading.endsWith('\nx')
    const rows = parse(
      embedded ? sheetRow(1, heading, '1', '10') : sheetRow(1, heading),
      sheetRow(2, 'Thing', '1', '10'),
    )

    expect(named(rows, 'Thing')).toMatchObject({
      tracking,
      booking_mode: bookingMode,
      needs_photo: 'true',
      flags: DEFAULTS,
    })
  })
})

describe('parseInventory: keys and order', () => {
  it('gives duplicate names in a category keys ending -2, -3, in sheet order', () => {
    const rows = parse(
      sheetRow(68, 'Truss\n(bolt)'),
      sheetRow(69, 'Base plate', '1', '10'),
      sheetRow(74, '(pin)'),
      sheetRow(76, 'Base plate\nBase plate', '2\n3', '10\n10'),
    )
    const key = rows[0]?.import_key ?? ''

    expect(key).toMatch(KEY)
    expect(rows.map((r) => [r.source_row, r.quantity, r.import_key])).toEqual([
      ['69', '1', key],
      ['76', '2', `${key}-2`],
      ['76', '3', `${key}-3`],
    ])
  })

  it('never repeats a key, even when a name already looks suffixed', () => {
    const rows = parse(
      sheetRow(4, 'Audio'),
      sheetRow(5, 'Cable\nCable\nCable 2\ncable', '1\n1\n1\n1', '1\n1\n1\n1'),
    )

    expect(new Set(rows.map((r) => r.import_key)).size).toBe(4)
    for (const row of rows) expect(row.import_key).toMatch(KEY)
  })

  it('derives the key from category and name only', () => {
    const [first] = parse(sheetRow(4, 'Audio'), sheetRow(5, "44' W/ 360° (cuvable", '1', '10'))
    const [moved] = parse(sheetRow(8, 'Audio'), sheetRow(90, "44' W/ 360° (cuvable", '7', 'repair'))
    const [elsewhere] = parse(sheetRow(4, 'Lifts'), sheetRow(5, "44' W/ 360° (cuvable", '1', '10'))

    expect(first?.import_key).toMatch(KEY)
    expect(moved?.import_key).toBe(first?.import_key)
    expect(elsewhere?.import_key).not.toBe(first?.import_key)
  })

  it('sorts by category then name, by code unit', () => {
    const rows = parse(
      sheetRow(1, 'Mixers/sound boards'),
      sheetRow(2, 'b\nB\na10\na9\nÉ\nz', '1\n1\n1\n1\n1\n1', '1\n1\n1\n1\n1\n1'),
      sheetRow(3, 'Audio'),
      sheetRow(4, 'zz', '1', '1'),
    )

    expect(rows.map((r) => `${r.category}/${r.name}`)).toEqual([
      'audio/zz',
      'mixers/B',
      'mixers/a10',
      'mixers/a9',
      'mixers/b',
      'mixers/z',
      'mixers/É',
    ])
  })
})

describe('parseInventory: properties', () => {
  const item = fc.record({
    name: fc.constantFrom('Cable', 'cable', 'Cable 2', 'Base plate', 'Panisonic "x", y', 'W/ 360°'),
    quantity: fc.nat(200),
    price: fc.constantFrom('10', '12.29', '0.1', 'repair'),
  })

  // A sheet row: one to three items, whose quantity or price cell may be missing or a line short.
  const itemRow = fc.record({
    items: fc.array(item, { minLength: 1, maxLength: 3 }),
    quantityCell: fc.constantFrom('full', 'full', 'absent', 'short'),
    priceCell: fc.constantFrom('full', 'full', 'absent', 'short'),
    order: fc.nat(),
  })

  // A section is a heading with the rows below it. An embedded heading sits in its first row.
  const section = fc.record({
    heading: fc.constantFrom(
      { text: 'Audio', category: 'audio', embedded: false },
      { text: 'Truss\n(bolt)', category: 'truss', embedded: false },
      { text: '(pin)', category: 'truss', embedded: false },
      { text: 'Lasers', category: 'lasers', embedded: false },
      { text: 'Mics', category: 'microphones', embedded: true },
      { text: 'Dome', category: 'domes', embedded: true },
    ),
    rows: fc.array(itemRow, { minLength: 1, maxLength: 4 }),
    order: fc.nat(),
  })

  type Section = typeof section extends fc.Arbitrary<infer T> ? T : never
  type ItemRow = Section['rows'][number]

  const lines = (cell: string, values: string[]) => {
    if (cell === 'absent') return undefined
    if (cell === 'full') return values.join('\n')
    // One line short; with a single name that would empty the cell, so it gets one line too many.
    return values.length > 1 ? values.slice(1).join('\n') : [...values, ...values].join('\n')
  }

  /** Numbers the rows as they would stand in a sheet, keeping each section's rows together. */
  function layOut(sections: Section[]) {
    let next = 4
    return sections.map(({ heading, rows, order }) => {
      const headingRow = heading.embedded ? null : sheetRow(next++, heading.text)
      const body = rows.map((row: ItemRow, index) => {
        const names: string[] = row.items.map((i) => i.name)
        if (heading.embedded && index === 0) names.unshift(heading.text)
        const sheet = sheetRow(
          next++,
          names.join('\n'),
          lines(
            row.quantityCell,
            row.items.map((i) => String(i.quantity)),
          ),
          lines(
            row.priceCell,
            row.items.map((i) => i.price),
          ),
        )
        return { sheet, order: row.order, items: row.items, category: heading.category }
      })
      return { headingRow, body, order, embedded: heading.embedded }
    })
  }

  type Block = ReturnType<typeof layOut>[number]

  const inSheetOrder = (blocks: Block[]) =>
    blocks.flatMap((b) => [...(b.headingRow ? [b.headingRow] : []), ...b.body.map((r) => r.sheet)])

  /** Sections in another order, and rows in another order below the same heading. */
  const reordered = (blocks: Block[]) =>
    inSheetOrder(
      [...blocks]
        .sort((a, b) => a.order - b.order)
        .map((block) => {
          const fixed = block.embedded ? 1 : 0
          const rest = block.body.slice(fixed).sort((a, b) => a.order - b.order)
          return { ...block, body: [...block.body.slice(0, fixed), ...rest] }
        }),
    )

  const sheets = fc.array(section, { minLength: 1, maxLength: 5 }).map(layOut)

  it('gives identical CSV whatever order the sections and their items arrive in', async () => {
    await fc.assert(
      fc.property(sheets, (blocks) => {
        expect(csvOf(parseInventory(reordered(blocks)).rows)).toBe(
          csvOf(parseInventory(inSheetOrder(blocks)).rows),
        )
      }),
      { numRuns: 150 },
    )
  })

  it('writes exactly one row per item line, under its heading, with a unique key and no negative money', async () => {
    await fc.assert(
      fc.property(sheets, (blocks) => {
        const rows = parseInventory(inSheetOrder(blocks)).rows
        const expected = blocks.flatMap((b) =>
          b.body.flatMap((r) => r.items.map((i) => `${r.sheet.row}|${r.category}|${i.name}`)),
        )

        expect(rows.map((r) => `${r.source_row}|${r.category}|${r.name}`).sort()).toEqual(expected.sort())
        expect(new Set(rows.map((r) => r.import_key)).size).toBe(rows.length)
        for (const row of rows) {
          expect(row.import_key).toMatch(KEY)
          expect(row.price_cents).toMatch(/^\d*$/)
          expect(row.quantity).toMatch(/^\d*$/)
          expect(row.price_period).toBe(row.price_cents === '' ? '' : 'day')
        }
      }),
      { numRuns: 150 },
    )
  })
})
