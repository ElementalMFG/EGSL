import { describe, expect, it } from 'vitest'
import { smallQrCode } from '@/lib/auth/qr-picture'

// 006 T027: the service draws every square of a QR code by itself, 400 KB in all. The smaller picture must show the
// same squares.

const SIZE = 73
const EDGE = 12
const isBlack = (x: number, y: number) => (x * 7 + y * 13 + x * y) % 3 === 0

const rect = (x: number, y: number, colour: string) =>
  `<rect x="${EDGE + x * 3}" y="${EDGE + y * 3}" width="3" height="3" style="fill:${colour};stroke:none" />`
const all = Array.from({ length: SIZE * SIZE }, (_, n) => [n % SIZE, Math.floor(n / SIZE)] as const)
const whole = `data:image/svg+xml;utf-8,<?xml version="1.0"?>
<svg width="243" height="243" xmlns="http://www.w3.org/2000/svg">
${all.map(([x, y]) => rect(x, y, isBlack(x, y) ? 'black' : 'white')).join('\n')}
</svg>`

const textOf = (picture: string) => Buffer.from(picture.split('base64,')[1] ?? '', 'base64').toString()

describe('smallQrCode()', () => {
  it('shows the same squares in a small part of the size', () => {
    const small = smallQrCode(whole)
    expect(small.length).toBeLessThan(40_000)
    const svg = textOf(small)
    expect(svg).toContain('viewBox="0 0 243 243"')

    const black = new Set<string>()
    for (const [, x, y, width] of svg.matchAll(/M(\d+) (\d+)h(\d+)v3h-\d+z/g)) {
      for (let at = 0; at < Number(width); at += 3) black.add(`${Number(x) + at} ${y}`)
    }
    const expected = all.filter(([x, y]) => isBlack(x, y)).map(([x, y]) => `${EDGE + x * 3} ${EDGE + y * 3}`)
    expect(black).toEqual(new Set(expected))
  })

  it.each([
    ['nothing it knows', 'data:image/svg+xml;utf-8,<svg/>'],
    ['another colour', whole.replace('fill:black', 'fill:red')],
    ['another size', whole.replace('width="3" height="3"', 'width="9" height="3"')],
    ['something besides squares', whole.replace('</svg>', '<path d="M0 0h9v9z"/></svg>')],
  ])('leaves a picture with %s as it is', (_, picture) => {
    expect(smallQrCode(picture)).toBe(picture)
  })
})
