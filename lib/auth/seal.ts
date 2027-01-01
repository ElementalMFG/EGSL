import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'
import { z, type ZodType } from 'zod'
import { normalEmail } from '@/lib/auth/normal-email'

const CIPHER = 'aes-256-gcm'
const IV_BYTES = 12
const TAG_BYTES = 16

/** One secret in the environment gives a separate key for each purpose. */
const keyFor = (purpose: string, key: string) =>
  Buffer.from(hkdfSync('sha256', key, '', `eg-platform/${purpose}/v1`, 32))

/** The step a value is made for. Another step refuses it. */
export type SealPurpose =
  | 'sign_in_address'
  | 'sign_up_address'
  | 'reset_address'
  | 'link_token'
  | 'link_address'
  | 'sign_out_everywhere'
  | 'admin_app'
  | 'provider_return'
  | 'apple_nonce'

const envelope = z.object({ endsAt: z.number(), value: z.unknown() })

/** Encrypts a value for a cookie. The browser can neither read nor change it, nor extend its life. */
export function seal(
  value: unknown,
  options: { purpose: SealPurpose; ttlSeconds: number },
  key: string,
): string {
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(CIPHER, keyFor('seal', key), iv, { authTagLength: TAG_BYTES })
  cipher.setAAD(Buffer.from(options.purpose))
  const content = JSON.stringify({ endsAt: Date.now() + options.ttlSeconds * 1000, value })
  const sealed = Buffer.concat([cipher.update(content, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString('base64url')
}

/**
 * The value, or null when it was changed, is too old, or was made for another purpose or shape.
 */
export function unseal<T>(
  text: string,
  options: { purpose: SealPurpose; schema: ZodType<T> },
  key: string,
): T | null {
  const bytes = Buffer.from(text, 'base64url')
  // Decoding ignores wrong characters and spare bits; only the exact text counts.
  if (bytes.length <= IV_BYTES + TAG_BYTES || bytes.toString('base64url') !== text) return null
  try {
    const iv = bytes.subarray(0, IV_BYTES)
    const decipher = createDecipheriv(CIPHER, keyFor('seal', key), iv, { authTagLength: TAG_BYTES })
    decipher.setAAD(Buffer.from(options.purpose))
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES))
    const content = Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()])
    const { endsAt, value } = envelope.parse(JSON.parse(content.toString('utf8')))
    return Date.now() < endsAt ? options.schema.parse(value) : null
  } catch {
    return null
  }
}

/** Stands for an app code in the database. Without the key, all million codes could be tried in a moment. */
export const appCodeHash = (code: string, key: string): Buffer =>
  createHmac('sha256', keyFor('app_code', key)).update(code).digest()

/** Stands for an address in the database, where addresses without an account are never readable. */
export const addressHash = (email: string, key: string): Buffer =>
  createHmac('sha256', keyFor('address', key)).update(normalEmail(email)).digest()
