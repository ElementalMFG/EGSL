// Turns the rows of the owner's inventory sheet into review rows
// (specs/001-data-foundation/contracts/inventory-review-csv.md, research R6).
// Nothing is corrected or guessed: what the sheet does not say stays blank and is flagged.
import { COLUMNS } from './csv.ts'
import type { SheetRow } from './xlsx.ts'

/** One row of the review file: every column as the text of its CSV cell ('' when empty). */
export type ReviewRow = Record<(typeof COLUMNS)[number], string>

export type EmbeddedHeading = { row: number; text: string }

/** Headings that fill their own cell. */
const STANDALONE_HEADINGS = new Map([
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
])

/** Headings typed as the first line of an item cell. */
const EMBEDDED_HEADINGS = new Map([
  ['Mics', 'microphones'],
  ['Lighting', 'lighting'],
  ['Video Wall', 'video-wall'],
  ['Dome', 'domes'],
  ['Hazers', 'hazers'],
  ['Projection stages', 'projection-stages'],
])

const SERIALIZED = new Set(['mixers', 'projectors', 'lasers', 'lifts', 'domes'])
const QUOTE_ONLY = new Set(['lasers', 'lifts', 'cryo', 'domes', 'projection-stages', 'truss'])
const MISSPELLINGS = ['extention', 'cuvable', 'Panisonic']

/** A sheet price such as `12.29`, as integer cents; null when it is not an amount. */
export function priceToCents(raw: string): number | null {
  const match = /^([0-9]+)(?:\.([0-9]{1,2}))?$/.exec(raw)
  if (!match) return null

  const [, units = '', fraction = ''] = match
  const cents = Number.parseInt(units + fraction.padEnd(2, '0'), 10)
  return Number.isSafeInteger(cents) ? cents : null
}

const lines = (cell: string | undefined): string[] =>
  (cell ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')

const slug = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

function uniqueKey(base: string, taken: Set<string>): string {
  let key = base
  for (let suffix = 2; taken.has(key); suffix++) key = `${base}-${suffix}`
  taken.add(key)
  return key
}

/** The values the sheet row gives one item; undefined where its cell gives none. */
type Item = {
  row: number
  category: string
  name: string
  quantity: string | undefined
  price: string | undefined
  mismatch: boolean
}

function reviewRow(item: Item, importKey: string): ReviewRow {
  const { row, category, name, mismatch } = item
  // With unequal line counts no value can be trusted to belong to any name.
  const quantity = !mismatch && /^[0-9]+$/.test(item.quantity ?? '') ? item.quantity : undefined
  const cents = mismatch ? null : priceToCents(item.price ?? '')

  const flags = [
    cents === null && !(mismatch && item.price !== undefined) && 'no-price',
    quantity === undefined && !(mismatch && item.quantity !== undefined) && 'no-quantity',
    !mismatch && item.price?.toLowerCase() === 'repair' && 'repair',
    // A price with an empty quantity cell. Unreadable text there is only `no-quantity`.
    !mismatch && item.quantity === undefined && cents !== null && 'package',
    mismatch && 'split-mismatch',
    'default:tracking',
    'default:booking',
    MISSPELLINGS.some((word) => name.includes(word)) && 'misspelling?',
  ]

  return {
    import_key: importKey,
    category,
    name,
    quantity: quantity === undefined ? '' : String(Number.parseInt(quantity, 10)),
    price_cents: cents === null ? '' : String(cents),
    price_period: cents === null ? '' : 'day',
    tracking: SERIALIZED.has(category) ? 'serialized' : 'pooled',
    booking_mode: QUOTE_ONLY.has(category) ? 'quote_only' : 'self_serve',
    needs_photo: 'true',
    flags: flags.filter(Boolean).join(';'),
    source_row: String(row),
  }
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export function parseInventory(sheet: SheetRow[]): {
  rows: ReviewRow[]
  embeddedHeadings: EmbeddedHeading[]
} {
  const rows: ReviewRow[] = []
  const embeddedHeadings: EmbeddedHeading[] = []
  const keys = new Set<string>()
  let category: string | undefined

  for (const { row, cells } of [...sheet].sort((a, b) => a.row - b.row)) {
    const names = lines(cells.A)
    const quantities = lines(cells.B)
    const prices = lines(cells.C)
    const cell = names.join('\n')

    // The column titles.
    if (cell === 'ITEM' && quantities.join() === 'QTY' && prices.join() === 'PRICE') continue

    const standalone = STANDALONE_HEADINGS.get(cell)
    if (standalone !== undefined && quantities.length === 0 && prices.length === 0) {
      category = standalone
      continue
    }

    const heading = names[0] ?? ''
    const embedded = EMBEDDED_HEADINGS.get(heading)
    if (embedded !== undefined) {
      category = embedded
      embeddedHeadings.push({ row, text: heading })
      names.shift()
      if (quantities[0] === 'QTY') quantities.shift()
      if (prices[0] === 'PRICE') prices.shift()
    }

    if (names.length === 0) {
      // Values without a name would otherwise vanish from the review file.
      if (quantities.length > 0 || prices.length > 0) {
        throw new Error(`sheet row ${row} has a quantity or price but no item name`)
      }
      continue
    }
    if (category === undefined) throw new Error(`sheet row ${row} comes before the first heading`)

    // An empty cell is missing information; a cell with another number of lines is a mismatch.
    const mismatch = [quantities, prices].some((v) => v.length > 0 && v.length !== names.length)

    for (const [index, name] of names.entries()) {
      const item = {
        row,
        category,
        name,
        // Under a mismatch only "was anything written" still matters.
        quantity: mismatch ? quantities[0] : quantities[index],
        price: mismatch ? prices[0] : prices[index],
        mismatch,
      }
      rows.push(reviewRow(item, uniqueKey(slug(`${category} ${name}`), keys)))
    }
  }

  // The sort is stable, so equal names stay in sheet order.
  rows.sort((a, b) => byCodeUnit(a.category, b.category) || byCodeUnit(a.name, b.name))
  return { rows, embeddedHeadings }
}
