import 'server-only'
import { createPublicKey, type KeyObject, verify } from 'node:crypto'
import { z } from 'zod'
import { normalEmail } from '@/lib/auth/normal-email'

// Checks the identity token that Apple's script hands to our page (specs/006 research R9). Apple's documents:
// developer.apple.com/documentation/signinwithapplejs/authorizationi/id_token and .../signinwithapple/verifying-a-user.
// One algorithm and one place for the keys, so Node's own crypto is enough and no package is needed.

const KEYS_URL = 'https://appleid.apple.com/auth/keys'
/** The documents name the first. The second has the same keys and names itself in its openid-configuration. */
const ISSUERS = ['https://appleid.apple.com', 'https://account.apple.com']

const KEYS_LAST_MS = 60 * 60 * 1000
/** Between two fetches for a key that we do not know: anybody can make up names of keys. */
const PAUSE_MS = 30 * 1000
const TIME_LIMIT_MS = 5000
/** So that a clock of ours that is a little behind refuses nobody. */
const CLOCK_SECONDS = 30
const MAX_LENGTH = 10_000

/** `why` names the check that failed, for the log. */
type Checked =
  | { ok: true; appleId: string; email: string }
  | { ok: false; reason: 'start_again' | 'unconfirmed'; why: string }

/** Apple is out of reach or answers something else. */
class AppleKeysMissing extends Error {
  override name = 'AppleKeysMissing'
}

// No `crit`: it names conditions that we would have to know.
const headerSchema = z.object({
  alg: z.literal('RS256'),
  kid: z.string().min(1),
  crit: z.undefined().optional(),
})
const claimsSchema = z.object({
  iss: z.string(),
  aud: z.string(),
  sub: z.string().min(1).max(255),
  iat: z.number(),
  exp: z.number(),
  nonce: z.string().optional(),
  email: z.unknown().optional(),
  email_verified: z.unknown().optional(),
})
const keySetSchema = z.object({ keys: z.array(z.looseObject({ kid: z.string() })).min(1) })
const signingKey = z.looseObject({
  kty: z.literal('RSA'),
  use: z.literal('sig'),
  alg: z.literal('RS256'),
  n: z.string(),
  e: z.string(),
})

let known: { keys: Map<string, KeyObject>; at: number } | null = null
let triedAt = -Infinity
let fetching: Promise<Map<string, KeyObject>> | null = null

async function fetchKeys(): Promise<Map<string, KeyObject>> {
  triedAt = Date.now()
  const answer: unknown = await fetch(KEYS_URL, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(TIME_LIMIT_MS),
  })
    .then((response) => (response.ok ? response.json() : null))
    .catch(() => null)
  const set = keySetSchema.safeParse(answer)
  if (!set.success) throw new AppleKeysMissing()
  const keys = new Map<string, KeyObject>()
  for (const { kid, ...fields } of set.data.keys) {
    const jwk = signingKey.safeParse(fields)
    if (jwk.success) keys.set(kid, createPublicKey({ key: jwk.data, format: 'jwk' }))
  }
  known = { keys, at: Date.now() }
  return keys
}

/** Everybody who asks at the same moment waits for the same fetch. */
const newKeys = () => (fetching ??= fetchKeys().finally(() => (fetching = null)))

async function keyNamed(kid: string): Promise<KeyObject | undefined> {
  if (!known || Date.now() - known.at > KEYS_LAST_MS) return (await newKeys()).get(kid)
  const key = known.keys.get(kid)
  // Apple changes its keys from time to time.
  if (key || (!fetching && Date.now() - triedAt < PAUSE_MS)) return key
  return (await newKeys()).get(kid)
}

function read<Schema extends z.ZodType>(schema: Schema, part: string): z.output<Schema> | null {
  try {
    return schema.safeParse(JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))).data ?? null
  } catch {
    return null
  }
}

/** Throws when Apple's keys cannot be had. */
export async function checkAppleToken(
  token: string,
  expected: { clientId: string; nonce: string },
): Promise<Checked> {
  const refused = (why: string): Checked => ({ ok: false, reason: 'start_again', why })

  const parts = token.length <= MAX_LENGTH ? token.split('.') : []
  const [head = '', body = '', signature = ''] = parts
  const header = parts.length === 3 ? read(headerSchema, head) : null
  if (!header) return refused('header')
  const key = await keyNamed(header.kid)
  if (!key) return refused('kid')
  const signed = Buffer.from(`${head}.${body}`)
  if (!verify('RSA-SHA256', signed, key, Buffer.from(signature, 'base64url'))) return refused('signature')

  const claims = read(claimsSchema, body)
  const now = Date.now() / 1000
  if (!claims) return refused('claims')
  if (!ISSUERS.includes(claims.iss)) return refused('iss')
  if (claims.aud !== expected.clientId) return refused('aud')
  if (claims.exp <= now) return refused('exp')
  if (claims.iat > now + CLOCK_SECONDS) return refused('iat')
  // Apple's script sends our value on as it is, and nobody hashes it. We always send one, so it must come back,
  // whatever `nonce_supported` says.
  if (claims.nonce !== expected.nonce) return refused('nonce')

  // Accounts of schools and companies can have no address, or one that Apple did not check.
  const email = z.string().transform(normalEmail).pipe(z.email()).safeParse(claims.email)
  if (!email.success) return { ok: false, reason: 'unconfirmed', why: 'email' }
  if (claims.email_verified !== true && claims.email_verified !== 'true') {
    return { ok: false, reason: 'unconfirmed', why: 'email_verified' }
  }
  return { ok: true, appleId: claims.sub, email: email.data }
}
