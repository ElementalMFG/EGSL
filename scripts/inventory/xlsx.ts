// Dependency-free reader of the first worksheet of an .xlsx file (001 research R4). An .xlsx file is
// a zip of XML parts; only what a plain table needs is read here.
import { inflateRawSync } from 'node:zlib'

/** `cells` is keyed by column letter and holds each value as text; empty cells are left out. */
export type SheetRow = { row: number; cells: Record<string, string> }

const SHEET = 'xl/worksheets/sheet1.xml'
const SHARED_STRINGS = 'xl/sharedStrings.xml'

const END_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50
const END_LENGTH = 22
const MAX_COMMENT_LENGTH = 0xffff

class UnreadableWorkbook extends Error {
  constructor(reason: string, options?: ErrorOptions) {
    super(`not a readable .xlsx file: ${reason}`, options)
  }
}

function findEndRecord(file: Buffer): number {
  const lowest = Math.max(0, file.length - END_LENGTH - MAX_COMMENT_LENGTH)
  for (let at = file.length - END_LENGTH; at >= lowest; at--) {
    if (file.readUInt32LE(at) === END_SIGNATURE) return at
  }
  throw new UnreadableWorkbook('it is not a zip archive')
}

/**
 * The named parts of the archive, as XML text. Sizes and offsets come from the central directory:
 * a zip written as a stream leaves them zero in the local headers.
 */
function readParts(file: Buffer, wanted: readonly string[]): Map<string, string> {
  const end = findEndRecord(file)
  const count = file.readUInt16LE(end + 10)
  let at = file.readUInt32LE(end + 16)
  const parts = new Map<string, string>()

  for (let index = 0; index < count; index++) {
    if (file.readUInt32LE(at) !== CENTRAL_SIGNATURE) {
      throw new UnreadableWorkbook('its zip directory is damaged')
    }
    const method = file.readUInt16LE(at + 10)
    const compressedSize = file.readUInt32LE(at + 20)
    const size = file.readUInt32LE(at + 24)
    const nameLength = file.readUInt16LE(at + 28)
    const extraLength = file.readUInt16LE(at + 30)
    const commentLength = file.readUInt16LE(at + 32)
    const local = file.readUInt32LE(at + 42)
    const name = file.toString('utf8', at + 46, at + 46 + nameLength)
    at += 46 + nameLength + extraLength + commentLength

    if (!wanted.includes(name)) continue
    if (file.readUInt32LE(local) !== LOCAL_SIGNATURE) {
      throw new UnreadableWorkbook(`the entry ${name} is damaged`)
    }
    const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28)
    const data = file.subarray(start, start + compressedSize)
    if (method !== 0 && method !== 8) {
      throw new UnreadableWorkbook(`the entry ${name} uses an unsupported compression method`)
    }
    const raw = method === 8 ? inflateRawSync(data) : data
    if (raw.length !== size) throw new UnreadableWorkbook(`the entry ${name} is truncated`)
    // XML end-of-line handling: a literal CRLF or CR reads as \n.
    parts.set(name, raw.toString('utf8').replace(/\r\n?/g, '\n'))
  }

  return parts
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

const decode = (text: string): string =>
  text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (_match, entity: string) => {
    if (!entity.startsWith('#')) return ENTITIES[entity] ?? ''
    const hex = entity.startsWith('#x')
    return String.fromCodePoint(Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10))
  })

/** The text of a shared or inline string: its `<t>` runs joined, without phonetic hints. */
const stringText = (xml: string): string =>
  Array.from(
    xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/t>)/g),
    (match) => decode(match[1] ?? ''),
  ).join('')

const attribute = (attributes: string, name: string): string | undefined =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1]

function cellText(attributes: string, body: string, shared: readonly string[]): string {
  const type = attribute(attributes, 't')
  if (type === 'inlineStr') return stringText(body)

  const value = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body)?.[1]
  if (value === undefined) return ''
  if (type !== 's') return decode(value)

  const text = shared[Number.parseInt(value, 10)]
  if (text === undefined) throw new UnreadableWorkbook(`shared string ${value} is missing`)
  return text
}

function readRows(sheet: string, shared: readonly string[]): SheetRow[] {
  if (!/<sheetData\b/.test(sheet)) throw new UnreadableWorkbook('the worksheet has no cell data')

  return Array.from(sheet.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g), (rowMatch) => {
    const row = Number.parseInt(attribute(rowMatch[1] ?? '', 'r') ?? '', 10)
    if (Number.isNaN(row)) throw new UnreadableWorkbook('a row has no number')

    const cells: Record<string, string> = {}
    for (const match of (rowMatch[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attributes = match[1] ?? ''
      const column = /^[A-Z]+/.exec(attribute(attributes, 'r') ?? '')?.[0]
      if (!column) throw new UnreadableWorkbook(`a cell in row ${row} has no reference`)
      const text = cellText(attributes, match[2] ?? '', shared)
      if (text !== '') cells[column] = text
    }
    return { row, cells }
  })
}

export function readSheet(file: Buffer): SheetRow[] {
  try {
    const parts = readParts(file, [SHEET, SHARED_STRINGS])
    const sheet = parts.get(SHEET)
    if (sheet === undefined) throw new UnreadableWorkbook(`it has no ${SHEET}`)

    // A workbook without any text has no shared strings part.
    const shared = Array.from(
      (parts.get(SHARED_STRINGS) ?? '').matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g),
      (match) => stringText(match[1] ?? ''),
    )
    return readRows(sheet, shared)
  } catch (error) {
    if (error instanceof UnreadableWorkbook) throw error
    // Out-of-range reads and inflate failures: the archive is cut short or corrupt.
    throw new UnreadableWorkbook('it is damaged or incomplete', { cause: error })
  }
}
