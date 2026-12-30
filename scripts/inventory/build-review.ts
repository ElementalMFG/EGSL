// `npm run inventory:review [-- <workbook.xlsx>]`: writes data/inventory/review.csv for the owner to
// correct.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { COLUMNS, formatCsv } from './csv.ts'
import { parseInventory } from './parse.ts'
import { readSheet } from './xlsx.ts'

const inRepo = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url))

const source = process.argv[2] ?? inRepo('data/inventory/source/eg-2025-inventory.xlsx')

try {
  const { rows, embeddedHeadings } = parseInventory(readSheet(readFileSync(source)))
  if (rows.length === 0) throw new Error('the sheet has no items')

  writeFileSync(
    inRepo('data/inventory/review.csv'),
    formatCsv([COLUMNS, ...rows.map((row) => COLUMNS.map((column) => row[column]))]),
  )

  const counts = new Map<string, number>()
  for (const flag of rows.flatMap((row) => row.flags.split(';'))) {
    counts.set(flag, (counts.get(flag) ?? 0) + 1)
  }
  console.log(`rows: ${rows.length}`)
  console.log(`embedded headings: ${embeddedHeadings.length}`)
  for (const [flag, count] of [...counts].sort()) console.log(`flag ${flag}: ${count}`)
} catch (error) {
  console.error(`inventory:review failed for ${source}: ${error instanceof Error ? error.message : error}`)
  process.exitCode = 1
}
