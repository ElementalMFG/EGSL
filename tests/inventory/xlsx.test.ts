import { describe, expect, it } from 'vitest'

import { readSheet, type SheetRow } from '@/scripts/inventory/xlsx'

import { buildWorkbook, type FixtureRow } from '../fixtures/inventory/build-workbook'

// 001 Task 8 (FR-009, research R4): the dependency-free reader of the owner's spreadsheet.
// `cells` is keyed by column letter and holds each value as text.

/** Rows that hold nothing may be listed or left out; only cells with values matter. */
const read = (rows: FixtureRow[], methods?: Parameters<typeof buildWorkbook>[1]): SheetRow[] =>
  readSheet(buildWorkbook(rows, methods)).filter((row) => Object.keys(row.cells).length > 0)

const one = (cell: FixtureRow['cells'][string]) => read([{ row: 1, cells: { A: cell } }])[0]?.cells.A

describe('readSheet', () => {
  it('reads shared strings with their row numbers and column letters, in sheet order', () => {
    expect(
      read([
        { row: 3, cells: { A: { shared: 'ITEM' }, B: { shared: 'QTY' }, C: { shared: 'PRICE' } } },
        { row: 30, cells: { A: { shared: 'SM58' } } },
      ]),
    ).toEqual([
      { row: 3, cells: { A: 'ITEM', B: 'QTY', C: 'PRICE' } },
      { row: 30, cells: { A: 'SM58' } },
    ])
  })

  it('joins the runs of a rich-text shared string and keeps later indexes aligned', () => {
    expect(
      read([
        { row: 1, cells: { A: { rich: ['Void ', 'nexus', '  XL'] } } },
        { row: 2, cells: { A: { shared: 'next' } } },
      ]),
    ).toEqual([
      { row: 1, cells: { A: 'Void nexus  XL' } },
      { row: 2, cells: { A: 'next' } },
    ])
  })

  it('reads inline strings', () => {
    expect(one({ inline: "Tomcat 10' black segment" })).toBe("Tomcat 10' black segment")
  })

  it('reads numbers as their stored text', () => {
    expect(
      read([{ row: 1, cells: { A: { number: '4' }, B: { number: '400' }, C: { number: '12.29' } } }])[0]
        ?.cells,
    ).toEqual({ A: '4', B: '400', C: '12.29' })
  })

  it('keeps the line breaks of a multi-line cell', () => {
    expect(one({ shared: 'SM57\nAudix drum mic set' })).toBe('SM57\nAudix drum mic set')
    expect(one({ inline: 'QTY\n28' })).toBe('QTY\n28')
  })

  // The owner's sheet stores CRLF inside its cells; XML end-of-line handling makes that one \n.
  it.each(['shared', 'inline'] as const)('reads a CRLF in a %s string as a single \\n', (kind) => {
    const value = 'Truss\r\n(bolt)'

    expect(one(kind === 'shared' ? { shared: value } : { inline: value })).toBe('Truss\n(bolt)')
  })

  it('keeps leading, trailing and inner spaces', () => {
    expect(one({ shared: '  Void Bias Q2  Amplifier ' })).toBe('  Void Bias Q2  Amplifier ')
  })

  it.each([
    ['shared', 'R&B <"Void"> 8\' 21" 360°'],
    ['inline', 'R&B <"Void"> 8\' 21" 360°'],
    ['shared', 'literal &lt; &amp; stays as typed'],
  ] as const)('decodes XML entities once in a %s string: %s', (kind, value) => {
    expect(one(kind === 'shared' ? { shared: value } : { inline: value })).toBe(value)
  })

  it('decodes numeric character references', () => {
    expect(one({ inlineXml: '360&#176; &#xB0;' })).toBe('360° °')
  })

  it('omits empty cells and does not let them swallow the next cell', () => {
    expect(
      read([
        { row: 1, cells: { A: { shared: 'f10' }, B: { blank: true }, C: { number: '3' } } },
        { row: 2, cells: {} },
        { row: 3, cells: { A: { blank: true }, B: { number: '1' } } },
      ]),
    ).toEqual([
      { row: 1, cells: { A: 'f10', C: '3' } },
      { row: 3, cells: { B: '1' } },
    ])
  })

  it.each([
    ['stored', 'stored'],
    ['deflated', 'deflated'],
    ['stored', 'deflated'],
    ['deflated', 'stored'],
  ] as const)('reads a %s sheet with %s shared strings', (sheet, sharedStrings) => {
    expect(read([{ row: 5, cells: { A: { shared: 'SM58' } } }], { sheet, sharedStrings })).toEqual([
      { row: 5, cells: { A: 'SM58' } },
    ])
  })
})
