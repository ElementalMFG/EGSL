import * as fc from 'fast-check'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { normalEmail } from '@/lib/auth/normal-email'
import { addressHash, seal, unseal, type SealPurpose } from '@/lib/auth/seal'

// 006 T015 (contracts/pages.md, research R6): values that travel through the browser, and the hash
// that stands for an address in the database.

const KEY = 'a-key-for-tests-only-0123456789abcdef'
const OTHER = 'another-key-for-tests-0123456789abcd'
const schema = z.object({ email: z.string() })
const purpose: SealPurpose = 'sign_in_address'
const value = { email: 'person@example.test' }

beforeEach(() => void vi.useFakeTimers({ now: new Date('2027-01-01T12:00:00Z') }))
afterEach(() => void vi.useRealTimers())

describe('seal and unseal', () => {
  it('gives every value back, in text a cookie can hold', async () => {
    await fc.assert(
      fc.property(fc.jsonValue(), (json) => {
        const text = seal(json, { purpose, ttlSeconds: 60 }, KEY)
        expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
        // JSON has no -0.
        expect(unseal(text, { purpose, schema: z.unknown() }, KEY)).toEqual(JSON.parse(JSON.stringify(json)))
      }),
    )
  })

  it('hides the content, and never gives the same text twice', () => {
    const text = seal(value, { purpose, ttlSeconds: 60 }, KEY)
    expect(Buffer.from(text, 'base64url').toString('latin1')).not.toContain('person')
    expect(seal(value, { purpose, ttlSeconds: 60 }, KEY)).not.toBe(text)
  })

  it('refuses every change of one character', async () => {
    const text = seal(value, { purpose, ttlSeconds: 60 }, KEY)
    await fc.assert(
      fc.property(
        fc.nat(text.length - 1),
        fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_=+/ .'),
        (at, character) => {
          fc.pre(text[at] !== character)
          expect(
            unseal(text.slice(0, at) + character + text.slice(at + 1), { purpose, schema }, KEY),
          ).toBeNull()
        },
      ),
      { numRuns: 1000 },
    )
    // The last character has spare bits that a decoder ignores.
    for (const last of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_') {
      if (last !== text.at(-1)) expect(unseal(text.slice(0, -1) + last, { purpose, schema }, KEY)).toBeNull()
    }
  })

  it('refuses any other text without throwing', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (text) => {
        expect(unseal(text, { purpose, schema: z.unknown() }, KEY)).toBeNull()
      }),
    )
    const text = seal(value, { purpose, ttlSeconds: 60 }, KEY)
    expect(unseal(text.slice(0, -4), { purpose, schema }, KEY)).toBeNull()
    expect(unseal(`${text}AAAA`, { purpose, schema }, KEY)).toBeNull()
  })

  it('refuses another key', () => {
    expect(unseal(seal(value, { purpose, ttlSeconds: 60 }, KEY), { purpose, schema }, OTHER)).toBeNull()
  })

  it('refuses a value made for another step', () => {
    const purposes: SealPurpose[] = [
      'sign_in_address',
      'sign_up_address',
      'reset_address',
      'link_token',
      'link_address',
      'sign_out_everywhere',
    ]
    for (const made of purposes) {
      const text = seal(value, { purpose: made, ttlSeconds: 60 }, KEY)
      for (const asked of purposes) {
        expect(unseal(text, { purpose: asked, schema }, KEY)).toEqual(made === asked ? value : null)
      }
    }
  })

  it('ends at its time', () => {
    const text = seal(value, { purpose, ttlSeconds: 60 }, KEY)
    vi.advanceTimersByTime(59_999)
    expect(unseal(text, { purpose, schema }, KEY)).toEqual(value)
    vi.advanceTimersByTime(1)
    expect(unseal(text, { purpose, schema }, KEY)).toBeNull()
  })

  it('never lives for ever by a wrong duration', () => {
    for (const ttlSeconds of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(unseal(seal(value, { purpose, ttlSeconds }, KEY), { purpose, schema }, KEY)).toBeNull()
    }
  })

  it('refuses content of another shape', () => {
    expect(unseal(seal({ id: 1 }, { purpose, ttlSeconds: 60 }, KEY), { purpose, schema }, KEY)).toBeNull()
  })
})

describe('addressHash', () => {
  it('is the same for every way to type one address', () => {
    const hash = addressHash('person@example.test', KEY)
    expect(hash).toHaveLength(32)
    expect(addressHash('  Person@Example.TEST\n', KEY).equals(hash)).toBe(true)
  })

  it('differs by address and by key', () => {
    const hash = addressHash('person@example.test', KEY)
    expect(addressHash('person2@example.test', KEY).equals(hash)).toBe(false)
    expect(addressHash('person@example.test', OTHER).equals(hash)).toBe(false)
  })
})

it('normalEmail trims and lowers', () => {
  expect(normalEmail('  Person@Example.TEST ')).toBe('person@example.test')
})
