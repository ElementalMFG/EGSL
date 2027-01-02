import { describe, expect, it } from 'vitest'
import { totp } from '../../e2e/accounts/support/totp'

// RFC 6238, appendix B, the SHA-1 rows. Its codes have eight digits; an app shows the last six of them.
// The secret is "12345678901234567890", written in base32 as an app gets it.
const SECRET = ['GEZDGNBV', 'GY3TQOJQ'].join('').repeat(2)

describe('totp', () => {
  it.each([
    [59, '94287082'],
    [1_111_111_109, '07081804'],
    [1_111_111_111, '14050471'],
    [1_234_567_890, '89005924'],
    [2_000_000_000, '69279037'],
    [20_000_000_000, '65353130'],
  ])('gives the published code at second %i', (second, code) => {
    expect(totp(SECRET, new Date(second * 1000))).toBe(code.slice(-6))
  })

  it('reads a secret typed in small letters with spaces and padding', () => {
    const typed = `${SECRET.toLowerCase().replaceAll(/(.{4})/g, '$1 ')}====`
    expect(totp(typed, new Date(59_000))).toBe('287082')
  })

  it('refuses a secret that is not base32', () => {
    expect(() => totp('not-base32!')).toThrow('base32')
  })
})
