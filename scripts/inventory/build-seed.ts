// `npm run inventory:seed [-- --input <approved.csv> --output <seed.sql>]`: turns the owner-approved
// inventory file into an idempotent seed (specs/001-data-foundation/contracts/inventory-review-csv.md).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

import { COLUMNS, parseCsv } from './csv.ts'

const HEADER = `-- Inventory, generated from the owner-approved review file by \`npm run inventory:seed\`. Do not edit.
-- Re-run: unchanged rows are not touched; items no longer in the file are retired, never deleted.
`

export const EMPTY_SEED = `${HEADER}
-- There is no approved file (data/inventory/approved.csv) yet, so this seed changes nothing.
`

// The slugs of supabase/seed/15-categories.sql. The upsert joins on them, so an unknown one would
// drop its row without an error. A test keeps the two lists equal.
export const CATEGORIES = [
  'audio',
  'mixers',
  'microphones',
  'dj-gear',
  'power-distribution',
  'lighting',
  'video-wall',
  'projectors',
  'truss',
  'domes',
  'lasers',
  'hazers',
  'lifts',
  'projection-stages',
  'cryo',
]

const FLAGS = [
  'no-price',
  'no-quantity',
  'repair',
  'package',
  'split-mismatch',
  'default:tracking',
  'default:booking',
  'misspelling?',
]

/** The largest `int`, the type of `pool_quantity`. */
const MAX_QUANTITY = 2_147_483_647

/** Each unit of a serialized item is one row of the seed. */
const MAX_UNITS = 999

type Item = {
  importKey: string
  category: string
  name: string
  quantity: number | null
  priceCents: number | null
  pricePeriod: 'day' | null
  tracking: 'serialized' | 'pooled'
  bookingMode: 'self_serve' | 'quote_only'
  needsPhoto: boolean
  repair: boolean
  isPackage: boolean
}

/** A string of digits as an integer no larger than `max`; undefined for anything else. */
function integer(text: string, max: number): number | undefined {
  if (!/^[0-9]+$/.test(text)) return undefined
  const value = Number.parseInt(text, 10)
  return value <= max ? value : undefined
}

function readItem(cells: Record<(typeof COLUMNS)[number], string>, line: number): Item {
  const key = cells.import_key
  const fail = (column: string, problem: string): never => {
    throw new Error(`row ${line}, import_key "${key}": ${column} ${problem}`)
  }
  const invalid = (column: (typeof COLUMNS)[number]) =>
    fail(column, `has the invalid value ${JSON.stringify(cells[column])}`)
  const oneOf = <T extends string>(column: (typeof COLUMNS)[number], values: readonly T[]): T =>
    values.find((value) => value === cells[column]) ?? invalid(column)
  const optional = (column: 'quantity' | 'price_cents', max: number): number | null =>
    cells[column] === '' ? null : (integer(cells[column], max) ?? invalid(column))

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) invalid('import_key')

  const flags = cells.flags === '' ? [] : cells.flags.split(';')
  if (!flags.every((flag) => FLAGS.includes(flag))) invalid('flags')
  if (flags.includes('split-mismatch')) fail('flags', 'still has split-mismatch')

  // Control characters include line breaks; U+FFFD marks a file that was not saved as UTF-8.
  const name = cells.name.trim()
  if (name === '' || /[\p{Cc}\uFFFD]/u.test(name)) invalid('name')

  const isPackage = flags.includes('package')
  const quantity = optional('quantity', MAX_QUANTITY)
  if (quantity === null && !isPackage) fail('quantity', 'is empty on a row that is not a package')

  const tracking = oneOf('tracking', ['serialized', 'pooled'])
  if (tracking === 'serialized' && quantity !== null && quantity > MAX_UNITS) {
    fail('quantity', `is over ${MAX_UNITS} on a serialized item`)
  }
  // Only units have a repair status, so a pooled item would be seeded as bookable.
  const repair = flags.includes('repair')
  if (repair && tracking === 'pooled') fail('flags', 'has repair on a pooled item')

  const priceCents = optional('price_cents', Number.MAX_SAFE_INTEGER)
  const pricePeriod = cells.price_period === '' ? null : oneOf('price_period', ['day'])
  if ((priceCents === null) !== (pricePeriod === null)) {
    fail('price_period', 'must be set exactly when price_cents is')
  }

  // A spreadsheet app may save a boolean as TRUE or FALSE.
  const needsPhoto = cells.needs_photo.toLowerCase()
  if (needsPhoto !== 'true' && needsPhoto !== 'false') invalid('needs_photo')

  if (integer(cells.source_row, Number.MAX_SAFE_INTEGER) === undefined) invalid('source_row')

  return {
    importKey: key,
    category: oneOf('category', CATEGORIES),
    name,
    quantity,
    priceCents,
    pricePeriod,
    tracking,
    bookingMode: oneOf('booking_mode', ['self_serve', 'quote_only']),
    needsPhoto: needsPhoto === 'true',
    repair,
    isPackage,
  }
}

function readItems(csv: string): Item[] {
  const [header = [], ...rows] = parseCsv(csv.replace(/^\uFEFF/, ''))

  for (const column of header) {
    if (!(COLUMNS as readonly string[]).includes(column)) {
      throw new Error(`unknown column "${column}"`)
    }
  }
  for (const column of COLUMNS) {
    const count = header.filter((name) => name === column).length
    if (count !== 1) throw new Error(`${count === 0 ? 'missing' : 'repeated'} column "${column}"`)
  }

  const keys = new Set<string>()
  return rows.map((row, index) => {
    const line = index + 2
    if (row.length !== header.length) {
      throw new Error(`row ${line} has ${row.length} fields, not ${header.length}`)
    }
    const cells = Object.fromEntries(header.map((column, at) => [column, row[at]]))
    const item = readItem(cells as Record<(typeof COLUMNS)[number], string>, line)
    if (keys.has(item.importKey)) throw new Error(`duplicate import_key "${item.importKey}"`)
    keys.add(item.importKey)
    return item
  })
}

/** A SQL literal. Every string that reaches the seed's statements goes through here. */
function literal(value: string | number | boolean | null): string {
  if (value === null) return 'null'
  return typeof value === 'string' ? `'${value.replaceAll("'", "''")}'` : String(value)
}

const tuples = (rows: (string | number | boolean | null)[][]): string =>
  rows.map((row) => `  (${row.map(literal).join(', ')})`).join(',\n')

const UPDATED = [
  'category_id',
  'name',
  'tracking',
  'pool_quantity',
  'booking_mode',
  'price_cents',
  'price_period',
  'needs_photo',
  'status',
]

function equipmentUpsert(items: Item[]): string {
  const values = tuples(
    items.map((item) => [
      item.importKey,
      item.category,
      item.name,
      item.tracking,
      item.tracking === 'pooled' ? item.quantity : null,
      item.bookingMode,
      item.priceCents,
      item.pricePeriod,
      item.needsPhoto,
    ]),
  )
  const columns = (table: string) => UPDATED.map((column) => `${table}.${column}`).join(', ')

  return `insert into public.equipment (import_key, category_id, name, tracking, pool_quantity, booking_mode, price_cents, price_period, needs_photo, status)
select v.import_key, c.id, v.name, v.tracking, v.pool_quantity::int, v.booking_mode, v.price_cents::bigint, v.price_period, v.needs_photo, 'active'
from (values
${values}
) as v (import_key, category_slug, name, tracking, pool_quantity, booking_mode, price_cents, price_period, needs_photo)
join public.equipment_categories as c on c.slug = v.category_slug
on conflict (import_key) do update
set ${UPDATED.map((column) => `${column} = excluded.${column}`).join(',\n  ')}
where (${columns('equipment')})
  is distinct from (${columns('excluded')});
`
}

/** Adds the missing units of serialized items and retires those above the approved quantity. */
function unitStatements(items: Item[]): string[] {
  const serialized = items.filter((item) => item.tracking === 'serialized')
  if (serialized.length === 0) return []

  const units = serialized.flatMap((item) =>
    Array.from({ length: item.quantity ?? 0 }, (_, index) => [
      item.importKey,
      `${item.importKey.toUpperCase()}-${String(index + 1).padStart(2, '0')}`,
      item.repair ? 'repair' : 'available',
    ]),
  )
  // An existing unit is left alone, so a status an admin changed survives.
  const insert = `insert into public.equipment_units (equipment_id, label, status)
select e.id, v.label, v.status
from (values
${tuples(units)}
) as v (import_key, label, status)
join public.equipment as e on e.import_key = v.import_key
on conflict (equipment_id, label) do nothing;
`
  const retire = `update public.equipment_units as u
set status = 'retired'
from public.equipment as e
join (values
${tuples(serialized.map((item) => [item.importKey, item.quantity]))}
) as v (import_key, quantity) on v.import_key = e.import_key
where u.equipment_id = e.id
  and u.status <> 'retired'
  and substring(u.label from ('^' || upper(v.import_key) || '-([0-9]+)$'))::numeric > v.quantity;
`
  return units.length === 0 ? [retire] : [insert, retire]
}

export function buildSeed(csv: string): string {
  const all = readItems(csv)
  const items = all.filter((item) => !item.isPackage)
  // With no item listed, the last statement would retire the whole inventory.
  if (items.length === 0) throw new Error('the file has no rows to seed')

  const packages = all.filter((item) => item.isPackage)
  const skipped =
    packages.length === 0
      ? []
      : [
          [
            '-- Skipped package rows (kits are defined in 007):',
            ...packages.map((item) => `--   ${item.importKey}`),
            '',
          ].join('\n'),
        ]
  const retireAbsent = `update public.equipment
set status = 'retired'
where status <> 'retired'
  and import_key not in (
${items.map((item) => `    ${literal(item.importKey)}`).join(',\n')}
  );
`

  return [HEADER, ...skipped, equipmentUpsert(items), ...unitStatements(items), retireAbsent].join('\n')
}

const inRepo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

function main(): void {
  let input = inRepo('data/inventory/approved.csv')
  try {
    const { values } = parseArgs({
      options: { input: { type: 'string' }, output: { type: 'string' } },
    })
    input = values.input ?? input
    const output = values.output ?? inRepo('supabase/seed/20-inventory.sql')

    // Only the default file may be absent: the owner has not approved one yet.
    const none = values.input === undefined && !existsSync(input)
    writeFileSync(output, none ? EMPTY_SEED : buildSeed(readFileSync(input, 'utf8')))
    console.log(none ? `no approved file at ${input}; wrote the empty seed to ${output}` : `wrote ${output}`)
  } catch (error) {
    console.error(`inventory:seed failed for ${input}: ${error instanceof Error ? error.message : error}`)
    process.exitCode = 1
  }
}

// The tests import this module; only `node scripts/inventory/build-seed.ts` writes a file.
if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
