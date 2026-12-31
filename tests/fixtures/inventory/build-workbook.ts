import { crc32, deflateRawSync } from 'node:zlib'

// A tiny .xlsx built in memory for the reader's tests: a real zip (local headers, central directory,
// end record) holding the workbook parts, with both stored and deflated entries.

export type FixtureCell =
  | { shared: string }
  /** A rich-text shared string: one `<r>` run per element. */
  | { rich: string[] }
  | { inline: string }
  /** An inline string whose XML is written as given, without escaping. */
  | { inlineXml: string }
  | { number: string }
  /** A styled cell with no value, as spreadsheets write for blank formatted cells. */
  | { blank: true }

export type FixtureRow = { row: number; cells: Record<string, FixtureCell> }

/** XML-escapes text. Newlines stay literal, as Excel writes them. */
export const xml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')

const DECLARATION = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n'
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'

const text = (value: string) => `<t xml:space="preserve">${xml(value)}</t>`

export function sheetParts(rows: readonly FixtureRow[]): { sheet: string; sharedStrings: string } {
  const shared: string[] = []
  const addShared = (item: string) => shared.push(item) - 1

  const body = rows
    .map(({ row, cells }) => {
      const xmlCells = Object.entries(cells).map(([column, cell]) => {
        const ref = `r="${column}${row}"`
        if ('blank' in cell) return `<c ${ref} s="1"/>`
        if ('number' in cell) return `<c ${ref} s="2"><v>${cell.number}</v></c>`
        if ('inlineXml' in cell) return `<c ${ref} t="inlineStr"><is><t>${cell.inlineXml}</t></is></c>`
        if ('inline' in cell) return `<c ${ref} t="inlineStr"><is>${text(cell.inline)}</is></c>`
        const item =
          'shared' in cell
            ? `<si>${text(cell.shared)}</si>`
            : `<si>${cell.rich.map((run) => `<r><rPr><b/><sz val="11"/></rPr>${text(run)}</r>`).join('')}</si>`
        return `<c ${ref} s="1" t="s"><v>${addShared(item)}</v></c>`
      })
      return xmlCells.length === 0 ? `<row r="${row}"/>` : `<row r="${row}">${xmlCells.join('')}</row>`
    })
    .join('')

  return {
    sheet: `${DECLARATION}<worksheet xmlns="${NS}"><sheetData>${body}</sheetData></worksheet>`,
    sharedStrings: `${DECLARATION}<sst xmlns="${NS}" count="${shared.length}" uniqueCount="${shared.length}">${shared.join('')}</sst>`,
  }
}

export type ZipEntry = { name: string; content: string; method: 'stored' | 'deflated' }

export function buildZip(entries: readonly ZipEntry[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.from(entry.content, 'utf8')
    const deflated = entry.method === 'deflated'
    const data = deflated ? deflateRawSync(raw) : raw
    const method = deflated ? 8 : 0
    const crc = crc32(raw)
    // Deflated entries are written the streaming way: sizes are zero in the local header and follow
    // the data, so only the central directory has them. The local header also carries an extra field
    // that the central one does not.
    const flags = deflated ? 0x0008 : 0
    const extra = Buffer.from([0xfe, 0xca, 0x02, 0x00, 0x00, 0x00])

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(deflated ? 0 : crc, 14)
    local.writeUInt32LE(deflated ? 0 : data.length, 18)
    local.writeUInt32LE(deflated ? 0 : raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(extra.length, 28)

    const descriptor = Buffer.alloc(deflated ? 16 : 0)
    if (deflated) {
      descriptor.writeUInt32LE(0x08074b50, 0)
      descriptor.writeUInt32LE(crc, 4)
      descriptor.writeUInt32LE(data.length, 8)
      descriptor.writeUInt32LE(raw.length, 12)
    }

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(flags, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt32LE(offset, 42)

    const record = Buffer.concat([local, name, extra, data, descriptor])
    locals.push(record)
    centrals.push(Buffer.concat([central, name]))
    offset += record.length
  }

  const directory = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)

  return Buffer.concat([...locals, directory, end])
}

/** `methods` picks how each of the two parts the reader needs is compressed. */
export function buildWorkbook(
  rows: readonly FixtureRow[],
  methods: { sheet: ZipEntry['method']; sharedStrings: ZipEntry['method'] } = {
    sheet: 'deflated',
    sharedStrings: 'stored',
  },
): Buffer {
  const { sheet, sharedStrings } = sheetParts(rows)
  return buildZip([
    { name: '[Content_Types].xml', content: `${DECLARATION}<Types/>`, method: 'stored' },
    { name: 'xl/worksheets/sheet1.xml', content: sheet, method: methods.sheet },
    { name: 'xl/sharedStrings.xml', content: sharedStrings, method: methods.sharedStrings },
  ])
}
