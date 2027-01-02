import { normalEmail } from '@/lib/auth/normal-email'

// The part of the check that also runs in the browser: keep the list and server code out of here.
// The server asks checkPassword() in common-passwords.ts, which adds the list.

export type PasswordFault = 'short' | 'long' | 'common' | 'address'

const MIN_CHARACTERS = 12
// What the sign-in service can hold: bcrypt reads no further.
const MAX_BYTES = 72

export const PASSWORD_MESSAGES: Record<PasswordFault, string> = {
  short: `Use at least ${MIN_CHARACTERS} characters.`,
  long: 'This password is too long. Use a shorter one.',
  common: 'This password is easy to guess. Try three or four words that do not belong together.',
  address: 'This password is too close to your email address.',
}

/** Characters, not UTF-16 units: an emoji is one. */
const lengthOf = (text: string) => Array.from(text).length

/** Everything that needs no list. Null means that nothing is wrong so far. */
export function checkPasswordShape(password: string, email: string): PasswordFault | null {
  if (lengthOf(password) < MIN_CHARACTERS) return 'short'
  if (new TextEncoder().encode(password).length > MAX_BYTES) return 'long'
  if (isMadeFrom(password.toLowerCase(), email)) return 'address'
  return isPattern(password.toLowerCase()) ? 'common' : null
}

/** Advice while typing. It never blocks: only checkPassword() decides. */
export function passwordAdvice(password: string, email: string): { level: 0 | 1 | 2 | 3; text: string } {
  const length = lengthOf(password)
  if (length === 0) {
    return { level: 0, text: `At least ${MIN_CHARACTERS} characters. A few words in a row work well.` }
  }
  const missing = MIN_CHARACTERS - length
  if (missing > 0) {
    return { level: 0, text: `${missing} more ${missing === 1 ? 'character' : 'characters'} needed.` }
  }
  const fault = checkPasswordShape(password, email)
  if (fault) return { level: 0, text: PASSWORD_MESSAGES[fault] }
  // The server also knows the list, so the meter must not promise too much.
  const last = 'The final check comes when you send it.'
  if (length < 16) return { level: 1, text: `Long enough. One more word makes it stronger. ${last}` }
  if (length < 20) return { level: 2, text: `Good. ${last}` }
  return { level: 3, text: `Strong. ${last}` }
}

/** True when the parts of the address are a large share, and little but digits and signs is left. */
function isMadeFrom(password: string, email: string): boolean {
  const [local = '', domain = ''] = normalEmail(email).split('@')
  const words = [local, ...domain.split('.').slice(0, -1)]
  const parts = words
    .flatMap((word) => [word, ...word.split(/[^\p{L}\p{N}]+/u), ...word.split(/\P{L}+/u)])
    .filter((part) => part.length >= 3)
    .sort((a, b) => b.length - a.length)

  let rest = password
  let found = 0
  for (const part of parts) {
    const pieces = rest.split(part)
    found += (pieces.length - 1) * part.length
    rest = pieces.join(' ')
  }
  return isLargeShare(found, password) && lengthOf(rest.replace(/\P{L}/gu, '')) < 6
}

const ROWS = [
  '12345678901234567890',
  'abcdefghijklmnopqrstuvwxyz',
  'qwertyuiop[]',
  "asdfghjkl;'",
  'zxcvbnm,./',
  '!@#$%^&*()_+',
  // The columns of the keyboard.
  ...['1qaz', '2wsx', '3edc', '4rfv', '5tgb', '6yhn', '7ujm', '8ik,', '9ol.', '0p;/'],
]
const WALKS = [...ROWS, ...ROWS.map((row) => Array.from(row).reverse().join(''))]

/** How many things one has to remember: a walk along the keyboard or one repeated key is one thing. */
function piecesOf(text: string): number {
  let pieces = 0
  for (let at = 0; at < text.length; pieces += 1) {
    let end = at + 1
    while (text[end] === text[at]) end += 1
    for (const walk of WALKS) {
      let length = 3
      while (at + length <= text.length && walk.includes(text.slice(at, at + length))) {
        end = Math.max(end, at + length)
        length += 1
      }
    }
    at = end - at >= 3 ? end : at + 1
  }
  return pieces
}

/** True when a word of this length is at least half of what one has to remember. */
export const isLargeShare = (length: number, password: string): boolean => length * 2 >= piecesOf(password)

const MIN_PIECES = 6

function isPattern(password: string): boolean {
  // A short text repeated, with digits or signs around it.
  const repeated = /^\P{L}*?(.{1,8}?)\1+\P{L}*$/u.exec(password)
  if (repeated) {
    const [, unit = ''] = repeated
    const times = password.split(unit).length - 1
    if (times * unit.length * 2 >= password.length) return true
  }
  if (piecesOf(password) < MIN_PIECES) return true
  // Two walks typed in turns: 1q2w3e4r5t6y.
  const turn = (odd: number) => Array.from(password).filter((_, index) => index % 2 === odd)
  return piecesOf(turn(0).join('')) + piecesOf(turn(1).join('')) < MIN_PIECES
}
