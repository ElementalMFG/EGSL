import { createHmac } from 'node:crypto'

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_SECONDS = 30

function fromBase32(text: string): Buffer {
  const letters = text.toUpperCase().replaceAll(/\s|=+$/g, '')
  const bytes: number[] = []
  let value = 0
  let bits = 0
  for (const letter of letters) {
    const index = ALPHABET.indexOf(letter)
    if (index < 0) throw new Error('The secret of an authenticator app must be base32')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push(value >> bits)
      value &= (1 << bits) - 1
    }
  }
  return Buffer.from(bytes)
}

/** The six digits an authenticator app shows for this secret (RFC 6238: SHA-1, 30 seconds). */
export function totp(secret: string, at = new Date()): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at.getTime() / 1000 / STEP_SECONDS)))
  const hash = createHmac('sha1', fromBase32(secret)).update(counter).digest()
  // RFC 4226 section 5.3: the last half byte says where the four bytes of the code begin.
  const start = hash.readUInt8(hash.length - 1) & 0xf
  const number = hash.readUInt32BE(start) & 0x7fffffff
  return String(number % 1_000_000).padStart(6, '0')
}
