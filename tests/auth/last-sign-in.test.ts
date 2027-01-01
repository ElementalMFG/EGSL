import { describe, expect, it } from 'vitest'
import { lastSignInWords } from '@/lib/auth/last-sign-in'

const when = (at: string) => `at ${at}`

describe('lastSignInWords()', () => {
  it.each([
    ['2027-01-01', true, 'at 2027-01-01'],
    // Signed in, then reset by another admin.
    ['2027-01-01', false, 'at 2027-01-01'],
    // Nobody finishes the set-up without signing in, so it is only older than the history.
    [undefined, true, 'Not in the last 90 days'],
    [undefined, false, 'Never'],
  ])('of %s, set-up finished: %s, is "%s"', (last, finished, words) => {
    expect(lastSignInWords(last, finished, when)).toBe(words)
  })
})
