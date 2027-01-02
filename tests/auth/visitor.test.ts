import { describe, expect, it } from 'vitest'
import { UNKNOWN_VISITOR, visitorOf } from '@/lib/auth/visitor'

// 006 T015 (research R6): the address the limits count by. The result is plain, without "/64",
// because the sign-in service receives the same text in a header.

const VERCEL = { onVercel: true, trustProxyHeader: false }
const PROXY = { onVercel: false, trustProxyHeader: true }
const BOTH = { onVercel: true, trustProxyHeader: true }
const NEITHER = { onVercel: false, trustProxyHeader: false }

const of = (headers: Record<string, string>, options = PROXY) => visitorOf(new Headers(headers), options).ip

describe('which header counts', () => {
  const both = { 'x-vercel-forwarded-for': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' }

  it('believes each header only where its own proxy writes it', () => {
    expect(of(both, VERCEL)).toBe('203.0.113.7')
    expect(of(both, PROXY)).toBe('198.51.100.1')
    expect(of(both, BOTH)).toBe('203.0.113.7')
    expect(of(both, NEITHER)).toBe(UNKNOWN_VISITOR)
  })

  it('gives a forged header no count of its own', () => {
    expect(of({ 'x-vercel-forwarded-for': '203.0.113.7' }, PROXY)).toBe(UNKNOWN_VISITOR)
    expect(of({ 'x-forwarded-for': '198.51.100.1' }, VERCEL)).toBe(UNKNOWN_VISITOR)
    expect(of({ 'x-real-ip': '198.51.100.1', forwarded: 'for=198.51.100.1' }, BOTH)).toBe(UNKNOWN_VISITOR)
  })

  it('takes the last entry, which our proxy added; a visitor can type the earlier ones', () => {
    expect(of({ 'x-forwarded-for': '1.1.1.1, 198.51.100.1' }, PROXY)).toBe('198.51.100.1')
  })

  it('puts everybody without a usable address into one shared count', () => {
    for (const value of ['', 'unknown', '999.1.1.1', "1.1.1.1'; drop table x", '1.1.1.1, nonsense']) {
      expect(of({ 'x-forwarded-for': value }, PROXY)).toBe(UNKNOWN_VISITOR)
      expect(of({ 'x-vercel-forwarded-for': value }, VERCEL)).toBe(UNKNOWN_VISITOR)
    }
    expect(of({}, BOTH)).toBe(UNKNOWN_VISITOR)
  })
})

describe('the form of the address', () => {
  it.each([
    ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2::'],
    ['2001:DB8:0001:0002:ffff::1', '2001:db8:1:2::'],
    ['2001:db8::1', '2001:db8:0:0::'],
    ['::1', '0:0:0:0::'],
    ['fe80::1%eth0', 'fe80:0:0:0::'],
    ['[2001:db8:1:2::9]:443', '2001:db8:1:2::'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::ffff:cb00:7107', '203.0.113.7'],
    ['203.0.113.7:5123', '203.0.113.7'],
  ])('%s counts as %s', (given, expected) => {
    expect(of({ 'x-forwarded-for': given })).toBe(expected)
  })

  it('separates two networks and joins one', () => {
    const ip = (value: string) => of({ 'x-forwarded-for': value })
    expect(ip('2001:db8:1:2::1')).toBe(ip('2001:db8:1:2:ffff::9'))
    expect(ip('2001:db8:1:2::1')).not.toBe(ip('2001:db8:1:3::1'))
  })
})
