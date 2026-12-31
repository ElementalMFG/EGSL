import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildSeed, CATEGORIES, EMPTY_SEED } from '@/scripts/inventory/build-seed'
import { COLUMNS, formatCsv, parseCsv } from '@/scripts/inventory/csv'

// 001 Task 9 (T020, T021, T022): the approved file becomes the inventory seed
// (contracts/inventory-review-csv.md). The hand-written fixture SQL is the format authority.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => readFileSync(`${ROOT}${path}`, 'utf8')

const CSV = read('tests/fixtures/inventory/approved.sample.csv')
const SQL = read('tests/fixtures/inventory/approved.sample.sql')

type Column = (typeof COLUMNS)[number]

const SPEAKER = 'sample-audio-speaker'
const PACKAGE = 'sample-domes-projections'
const CONSOLE = 'sample-mixers-console'

const table = () => parseCsv(CSV)

/** The sample with cells of one item replaced. */
function withCells(key: string, cells: Partial<Record<Column, string>>): string {
  const rows = table()
  const row = rows.find((candidate) => candidate[0] === key)
  if (!row) throw new Error(`no sample row ${key}`)
  for (const [column, value] of Object.entries(cells)) {
    row[COLUMNS.indexOf(column as Column)] = value
  }
  return formatCsv(rows)
}

/** The header and the named sample rows only. */
const only = (...keys: string[]) =>
  formatCsv(table().filter((row, index) => index === 0 || keys.includes(row[0] ?? '')))

/** The message of the error `buildSeed` throws; fails the test when it does not throw. */
function errorFor(csv: string): string {
  try {
    buildSeed(csv)
  } catch (error) {
    if (error instanceof Error) return error.message
  }
  throw new Error('buildSeed did not throw an Error')
}

describe('buildSeed', () => {
  it('writes the sample file as the fixture SQL, byte for byte', () => {
    expect(buildSeed(CSV)).toBe(SQL)
  })

  it('gives the same output for a file a spreadsheet saved: BOM, CRLF, TRUE and FALSE', () => {
    const saved = `\uFEFF${CSV.replaceAll(',true,', ',TRUE,')
      .replaceAll(',false,', ',FALSE,')
      .replaceAll('\n', '\r\n')}`
    expect(saved).toContain(',TRUE,')
    expect(saved).toContain(',FALSE,')

    expect(buildSeed(saved)).toBe(SQL)
  })

  it('writes no begin or commit, so it can run inside another transaction', () => {
    expect(buildSeed(CSV)).not.toMatch(/^\s*(begin|commit)\b/im)
  })

  it('lists every skipped package row in the comment', () => {
    const rows = table()
    const second = [...(rows.find((row) => row[0] === PACKAGE) ?? [])]
    second[0] = 'sample-domes-second'

    expect(buildSeed(formatCsv([...rows, second]))).toContain(
      `--   ${PACKAGE}\n--   sample-domes-second\n\ninsert into public.equipment `,
    )
  })

  it('writes no package comment when no row is a package', () => {
    const sql = buildSeed(only(SPEAKER, CONSOLE))

    expect(sql).not.toContain('Skipped package rows')
    expect(sql).toContain('never deleted.\n\ninsert into public.equipment ')
  })

  it('writes no unit statements when no item is serialized', () => {
    const sql = buildSeed(only(SPEAKER))

    expect(sql).not.toContain('equipment_units')
    expect(sql).toContain("import_key not in (\n    'sample-audio-speaker'\n  );\n")
  })

  it('numbers units with at least two digits', () => {
    const sql = buildSeed(withCells(CONSOLE, { quantity: '100' }))

    for (const label of ['-01', '-09', '-10', '-99', '-100']) {
      expect(sql).toContain(`'SAMPLE-MIXERS-CONSOLE${label}'`)
    }
    expect(sql).not.toContain("'SAMPLE-MIXERS-CONSOLE-101'")
  })

  it('still retires the units of a serialized item whose quantity is now 0', () => {
    const sql = buildSeed(withCells(CONSOLE, { quantity: '0' }))

    expect(sql).not.toContain("'SAMPLE-MIXERS-CONSOLE-01'")
    expect(sql).toContain(`('${CONSOLE}', 0),`)
  })

  it('has a commented, statement-free seed for when there is no approved file', () => {
    expect(EMPTY_SEED).toMatch(/^--/)
    expect(EMPTY_SEED.endsWith('\n')).toBe(true)
    for (const line of EMPTY_SEED.split('\n')) expect(line).toMatch(/^(--.*)?$/)
  })
})

describe('buildSeed rejects', () => {
  it('an unknown column, naming it', () => {
    const rows = table().map((row, index) => [...row, index === 0 ? 'colour' : 'red'])

    expect(errorFor(formatCsv(rows))).toContain('colour')
  })

  it.each(COLUMNS)('a file without the %s column, naming it', (column) => {
    const at = COLUMNS.indexOf(column)
    const rows = table().map((row) => row.filter((_, index) => index !== at))

    expect(errorFor(formatCsv(rows))).toContain(column)
  })

  it('a column given twice, naming it', () => {
    const rows = table().map((row) => [...row, row[2] ?? ''])

    expect(errorFor(formatCsv(rows))).toContain('name')
  })

  it('a row with a missing field, naming the row', () => {
    const rows = table().map((row) => (row[0] === CONSOLE ? row.slice(0, -1) : row))

    expect(errorFor(formatCsv(rows))).toMatch(/sample-mixers-console|(line|row) 5\b/)
  })

  it.each(['Sample_Console', 'sample--console', '-sample', ''])(
    'the import_key "%s", naming the column',
    (value) => {
      expect(errorFor(withCells(CONSOLE, { import_key: value }))).toContain('import_key')
    },
  )

  it.each<[Column, string]>([
    ['category', 'sample-category'],
    ['category', ''],
    ['name', ''],
    ['name', 'Sample\nconsole'],
    ['quantity', '-1'],
    ['quantity', '1.5'],
    ['quantity', 'two'],
    ['price_cents', '-1'],
    ['price_cents', '12.50'],
    ['price_cents', '1e3'],
    ['price_cents', '$5'],
    ['price_period', 'week'],
    ['price_period', ''],
    ['tracking', 'bulk'],
    ['booking_mode', 'self-serve'],
    ['needs_photo', 'yes'],
    ['needs_photo', ''],
    ['flags', 'sample-flag'],
    ['source_row', 'x'],
  ])('the %s value %j, naming the column and the row', (column, value) => {
    const message = errorFor(withCells(CONSOLE, { [column]: value }))

    expect(message).toContain(column)
    expect(message).toContain(CONSOLE)
  })

  it('a duplicate import_key, naming it', () => {
    expect(errorFor(withCells(CONSOLE, { import_key: SPEAKER }))).toContain(SPEAKER)
  })

  it('a remaining split-mismatch flag, naming the row', () => {
    const message = errorFor(withCells(CONSOLE, { flags: 'split-mismatch;default:tracking' }))

    expect(message).toContain('split-mismatch')
    expect(message).toContain(CONSOLE)
  })

  it('a row that is not a package and has no quantity, naming the row', () => {
    const message = errorFor(withCells(CONSOLE, { quantity: '', flags: 'no-quantity' }))

    expect(message).toContain('quantity')
    expect(message).toContain(CONSOLE)
  })

  it('a file with a header and no rows', () => {
    expect(errorFor(`${COLUMNS.join(',')}\n`)).toMatch(/no rows/i)
  })

  it('an empty file', () => {
    expect(() => buildSeed('')).toThrow(Error)
  })

  // Nothing would be listed as present, so the seed would retire the whole inventory.
  it('a file whose rows are all packages', () => {
    expect(errorFor(only(PACKAGE))).toMatch(/no rows/i)
  })
})

describe('060_seed_idempotency.test.sql', () => {
  it('inlines the fixture SQL unchanged', () => {
    const test = read('supabase/tests/database/060_seed_idempotency.test.sql')
    const inlined = /^-- >>> approved\.sample\.sql\n([\s\S]*?)^-- <<< approved\.sample\.sql$/m.exec(test)

    expect(inlined?.[1]).toBe(SQL)
  })
})

/** The slugs that supabase/seed/15-categories.sql inserts. */
function seededSlugs(sql: string): string[] {
  const rows = sql.replace(/^\s*--.*$/gm, '').matchAll(/\(\s*'([^']+)',\s*'[^']*',\s*[0-9]+\s*\)/g)
  const slugs = [...rows].map(([, slug = '']) => slug)
  if (slugs.length === 0) throw new Error('found no category slugs')
  return slugs
}

describe('buildSeed item rules', () => {
  it('rejects a repair flag on a pooled item, naming the column and the row', () => {
    const message = errorFor(withCells(SPEAKER, { flags: 'repair' }))

    expect(message).toContain('flags')
    expect(message).toContain(SPEAKER)
  })

  it('trims a name', () => {
    expect(buildSeed(withCells(CONSOLE, { name: '  Sample console \t' }))).toBe(SQL)
  })

  it('rejects a name that is empty after trimming', () => {
    const message = errorFor(withCells(CONSOLE, { name: '   ' }))

    expect(message).toContain('name')
    expect(message).toContain(CONSOLE)
  })

  it('accepts 999 units of a serialized item and rejects 1000', () => {
    expect(buildSeed(withCells(CONSOLE, { quantity: '999' }))).toContain("'SAMPLE-MIXERS-CONSOLE-999'")
    const message = errorFor(withCells(CONSOLE, { quantity: '1000' }))

    expect(message).toContain('quantity')
    expect(message).toContain(CONSOLE)
  })

  it('does not cap the quantity of a pooled item', () => {
    expect(buildSeed(withCells(SPEAKER, { quantity: '1000' }))).toContain("'pooled', 1000,")
  })
})

describe('category list', () => {
  it('matches the slugs of 15-categories.sql', () => {
    expect([...CATEGORIES]).toEqual(seededSlugs(read('supabase/seed/15-categories.sql')))
  })

  it('cannot match a file the slugs are not found in', () => {
    expect(() => seededSlugs('-- nothing here\n')).toThrow('no category slugs')
  })
})

describe('build-seed.ts command', () => {
  const OLD = '-- an earlier seed\n'

  /** Runs the script on a temporary folder whose output file already exists. */
  function run(input: string | null) {
    const folder = mkdtempSync(join(tmpdir(), 'eg-build-seed-'))
    try {
      const from = join(folder, 'approved.csv')
      const output = join(folder, 'seed.sql')
      if (input !== null) writeFileSync(from, input)
      writeFileSync(output, OLD)
      const { status, stderr } = spawnSync(
        process.execPath,
        [`${ROOT}scripts/inventory/build-seed.ts`, '--input', from, '--output', output],
        { encoding: 'utf8' },
      )
      return { status, stderr, output: readFileSync(output, 'utf8') }
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }

  it('writes the fixture SQL for the sample', () => {
    expect(run(CSV)).toMatchObject({ status: 0, output: SQL })
  })

  it('fails and leaves the output unchanged when the given input is missing', () => {
    const result = run(null)

    expect(result).toMatchObject({ status: 1, output: OLD })
    expect(result.stderr).toContain('ENOENT')
  })

  it('fails and leaves the output unchanged when the file is invalid', () => {
    const result = run(withCells(CONSOLE, { quantity: 'two' }))

    expect(result).toMatchObject({ status: 1, output: OLD })
    expect(result.stderr).toContain('quantity')
  })
})
