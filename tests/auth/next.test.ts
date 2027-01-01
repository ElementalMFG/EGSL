import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { safeNext } from '@/lib/auth/next'

// 006 T014 (FR-004, SC-008): the page to return to is always a page of this site.

const SITE = 'https://eg.example.test'
const HOME = '/customer'

const TRICKS: unknown[] = [
  'https://evil.example',
  'HTTPS://evil.example/customer',
  'https:evil.example',
  'https:/evil.example',
  '//evil.example',
  '///evil.example',
  '/\\evil.example',
  '\\\\evil.example',
  '\\/evil.example',
  '/\t/evil.example',
  '/\n/evil.example',
  '/\r/evil.example',
  '\t//evil.example',
  ' //evil.example',
  '/customer\r\nLocation: https://evil.example',
  '/customer\u0000',
  '/customer\u007f',
  '/customer\u0085',
  // `.` and `..` vanish when a browser resolves the address, which leaves `//`.
  '/.//evil.example',
  '/..//evil.example',
  '/%2e//evil.example',
  '/%2e%2e//evil.example',
  '/customer/..//evil.example',
  'javascript:alert(1)',
  'JaVaScRiPt:alert(1)',
  'java\nscript:alert(1)',
  'data:text/html,hello',
  'eg.example.test',
  'eg.example.test@evil.example',
  '@evil.example',
  '.evil.example',
  'customer',
  '?next=/customer',
  '#top',
  'https://eg.example.test.evil.example/',
  'https://eg.example.test@evil.example/',
  // Even our own address in full: only a path is ever needed.
  `${SITE}/customer`,
  '',
  `/${'a'.repeat(3000)}`,
  undefined,
  null,
  7,
  ['/customer'],
  { toString: () => '/customer' },
]

describe('safeNext', () => {
  it.each(TRICKS.map((trick) => [trick]))('refuses %j', (trick) => {
    expect(safeNext(trick, SITE)).toBe(HOME)
  })

  it.each([
    '/',
    '/customer',
    '/equipment/speakers?page=2&sort=name#list',
    '/equipment?q=a%20b',
    // Encoded, these stay part of the path of this site.
    '/%2f%2fevil.example',
    '/%5cevil.example',
    '/@evil.example',
  ])('keeps %s', (path) => {
    expect(safeNext(path, SITE)).toBe(path)
  })

  it('works when the site origin carries a slash or a port', () => {
    expect(safeNext('/customer?a=1', 'http://127.0.0.1:3000/')).toBe('/customer?a=1')
  })

  it('falls back when encoding makes the path too long', () => {
    expect(safeNext(`/${'é'.repeat(1000)}`, SITE)).toBe(HOME)
  })

  it('stays on this site for every text, and keeps its own result', async () => {
    const piece = fc.oneof(
      fc.constantFrom(
        '/',
        '\\',
        '.',
        '..',
        ':',
        '@',
        '?',
        '#',
        '%2e',
        '%2f',
        '%5c',
        '\t',
        '\n',
        'https:',
        'evil.example',
      ),
      fc.string({ unit: 'binary', maxLength: 3 }),
    )
    const text = fc.oneof(
      fc.string({ unit: 'grapheme', minLength: 200, maxLength: 2100, size: 'max' }).map((rest) => `/${rest}`),
      fc.string({ unit: 'binary' }),
      fc.string({ unit: piece, maxLength: 12 }),
      fc.string({ unit: piece, maxLength: 12 }).map((rest) => `/${rest}`),
    )
    await fc.assert(
      fc.property(text, (value) => {
        const next = safeNext(value, SITE)
        expect(next).toMatch(/^\/(?![/\\])/)
        expect(next.length).toBeLessThanOrEqual(2000)
        expect(new URL(next, SITE).origin).toBe(SITE)
        expect(safeNext(next, SITE)).toBe(next)
      }),
      { numRuns: 2000 },
    )
  })
})
