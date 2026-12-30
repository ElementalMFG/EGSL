// RFC 4180 CSV for the inventory review and approved files
// (specs/001-data-foundation/contracts/inventory-review-csv.md).

export const COLUMNS = [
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
] as const

const formatField = (field: string): string =>
  /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field

/** Every row ends with `\n`; a field is quoted only when it needs to be. */
export const formatCsv = (rows: readonly (readonly string[])[]): string =>
  rows.map((row) => `${row.map(formatField).join(',')}\n`).join('')

/** Reads `\n` or `\r\n` line endings, because a spreadsheet app may save either. */
export function parseCsv(text: string): string[][] {
  // One field and what ends it: a quoted or a bare value, then a comma, a line end or the end.
  const token = /(?:"((?:[^"]|"")*)"|(?!")((?:(?!\r\n)[^,\n])*))(,|\r?\n|$)/y
  const rows: string[][] = []
  let row: string[] = []

  while (token.lastIndex < text.length || row.length > 0) {
    const start = token.lastIndex
    const match = token.exec(text)
    if (!match) {
      const line = text.slice(0, start).split('\n').length
      throw new Error(`invalid CSV: badly quoted field on line ${line}`)
    }
    const [, quoted, bare, end] = match
    row.push(quoted === undefined ? (bare ?? '') : quoted.replaceAll('""', '"'))
    if (end !== ',') {
      rows.push(row)
      row = []
    }
  }

  return rows
}
