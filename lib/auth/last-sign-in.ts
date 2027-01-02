/** When an admin last signed in, as far as the history of 90 days knows. */
export function lastSignInWords(
  last: string | undefined,
  isFinished: boolean,
  when: (at: string) => string,
): string {
  if (last) return when(last)
  return isFinished ? 'Not in the last 90 days' : 'Never'
}
