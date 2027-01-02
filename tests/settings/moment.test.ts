import { describe, expect, it } from 'vitest'
import { inWords } from '@/lib/settings/moment'

describe('inWords()', () => {
  const at = '2027-01-02T03:04:00Z'

  it('writes a time in the time zone of the business', () => {
    expect(inWords(at, 'America/New_York')).toBe('January 1, 2027 at 10:04 PM EST')
    expect(inWords(at, 'America/New_York', 'short')).toBe('Jan 1, 2027, 10:04 PM EST')
  })

  it.each([undefined, null, 5, 'No/Such_Zone'])('writes UTC while the time zone is %s', (zone) => {
    expect(inWords(at, zone)).toBe('January 2, 2027 at 3:04 AM UTC')
  })
})
