/** A time in words, in the time zone of the business, or in UTC while that is missing or unknown. */
export function inWords(at: string, timeZone: unknown, month: 'long' | 'short' = 'long'): string {
  const write = (timeZone: string) =>
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month,
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      timeZone,
    })
      .format(new Date(at))
      // Some versions of the language data put a narrow space before AM and PM.
      .replace(/\u202f/g, ' ')
  try {
    return write(typeof timeZone === 'string' ? timeZone : 'UTC')
  } catch {
    return write('UTC')
  }
}
