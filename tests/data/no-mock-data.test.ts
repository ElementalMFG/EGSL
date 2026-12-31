import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import { buildSeed, EMPTY_SEED } from '@/scripts/inventory/build-seed'

// 001 Task 9 (T021, constitution VIII): the committed seeds hold owner facts only.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SEEDS = join(ROOT, 'supabase/seed')
const APPROVED = join(ROOT, 'data/inventory/approved.csv')
const SAMPLE = join(ROOT, 'tests/fixtures/inventory/approved.sample.csv')

const read = (path: string) => readFileSync(path, 'utf8')

/** The seed files of a folder that hold a placeholder phone number or filler text. */
const mockSeeds = (folder: string) =>
  readdirSync(folder)
    .filter((file) => file.endsWith('.sql'))
    .filter((file) => /\(555\)|lorem/i.test(read(join(folder, file))))

describe('inventory seed', () => {
  it('is what the approved file generates, or the empty seed while there is none', () => {
    const expected = existsSync(APPROVED) ? buildSeed(read(APPROVED)) : EMPTY_SEED

    expect(read(join(SEEDS, '20-inventory.sql'))).toBe(expected)
  })

  it('does not come from the test sample', () => {
    if (existsSync(APPROVED)) {
      expect(read(APPROVED)).not.toBe(read(SAMPLE))
      expect(read(APPROVED)).not.toMatch(/^sample-/m)
    }
    expect(read(join(SEEDS, '20-inventory.sql'))).not.toContain("'sample-")
  })
})

describe('seed files', () => {
  it('contain no (555) phone number and no lorem text', () => {
    expect(readdirSync(SEEDS)).toContain('10-settings.sql')
    expect(mockSeeds(SEEDS)).toEqual([])
  })

  it.each(["'(555) 555-0100'", "'Lorem ipsum'"])('would be caught holding %s', (value) => {
    const folder = mkdtempSync(join(tmpdir(), 'eg-seed-'))
    try {
      writeFileSync(join(folder, '99-mock.sql'), `select ${value};\n`)
      expect(mockSeeds(folder)).toEqual(['99-mock.sql'])
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })
})

describe('10-settings.sql', () => {
  const sql = read(join(SEEDS, '10-settings.sql')).replace(/^\s*--.*$/gm, '')

  it('gives every todo_owner row the value TODO(owner)', () => {
    const rows = [
      ...sql.matchAll(/\(\s*'([a-z0-9_.]+)',\s*to_jsonb\('((?:[^']|'')*)'::text\),\s*'(set|todo_owner)'/g),
    ]
    const todo = rows.filter(([, , , status]) => status === 'todo_owner')

    expect(todo.length).toBeGreaterThan(0)
    // No todo_owner row escapes the pattern above.
    expect(todo).toHaveLength(sql.split("'todo_owner'").length - 1)
    expect(todo.filter(([, , value]) => value !== 'TODO(owner)').map(([, key]) => key)).toEqual([])
  })

  it('never overwrites an existing key, so a re-seed keeps what an admin edited', () => {
    expect(sql).toMatch(/on conflict \(key\) do nothing;/i)
    expect(sql).not.toMatch(/\bdo\s+update\b/i)
  })
})
