// The configuration contract: specs/001-data-foundation/contracts/env.md.
// next.config.ts, scripts and tests load this in plain Node: no `server-only`, no `@/` imports.
import { z } from 'zod'

export type EnvSource = Record<string, string | undefined>

// Messages are fixed text, so a configuration error can never print a value.
const message = (rule: string) => ({
  error: (issue: { input?: unknown }) => (issue.input === undefined ? 'is required' : rule),
})

const text = z.string(message('must be a string'))
const url = z.url({ protocol: /^https?$/, ...message('must be an http(s) URL') })
const email = z.email(message('must be an email address'))
const prefixed = (pattern: RegExp, rule: string) => z.string().regex(pattern, rule)

const secret = text.trim().min(32, { error: 'must have at least 32 characters' })

const PROVIDERS = ['google', 'azure', 'apple'] as const

const serviceRoleClaims = z.object({ role: z.literal('service_role') })

/** A secret key or a legacy service_role JWT. Both bypass row-level security. */
function isSecretSupabaseKey(value: string): boolean {
  const key = value.trim()
  if (key.startsWith('sb_secret_')) return true
  try {
    // `atob` exists in browsers and in Node, but does not know base64url's `-` and `_`.
    const payload = (key.split('.')[1] ?? '').replaceAll('-', '+').replaceAll('_', '/')
    return serviceRoleClaims.safeParse(JSON.parse(atob(payload))).success
  } catch {
    return false // Not a JWT.
  }
}

const clientSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: url,
  // Next.js puts this value in the browser bundle.
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: text.refine((value) => !isSecretSupabaseKey(value), {
    error: 'must be a publishable key, not a secret or service_role key',
  }),
  NEXT_PUBLIC_SITE_URL: url,
  // Required from 011.
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: prefixed(
    /^pk_(test|live)_/,
    'must start with pk_test_ or pk_live_',
  ).optional(),
  // Required when AUTH_PROVIDERS has apple.
  NEXT_PUBLIC_APPLE_CLIENT_ID: text.optional(),
  // The robot check on our forms: both of its keys or none.
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: text.optional(),
})

const serverSchema = clientSchema.extend({
  SUPABASE_SECRET_KEY: text,
  // Required from 011/012.
  STRIPE_SECRET_KEY: prefixed(/^sk_(test|live)_/, 'must start with sk_test_ or sk_live_').optional(),
  STRIPE_WEBHOOK_SECRET: prefixed(/^whsec_/, 'must start with whsec_').optional(),
  // Required on a live site (`betweenKeys` below).
  RESEND_API_KEY: prefixed(/^re_/, 'must start with re_').optional(),
  EMAIL_FROM: email.optional(),
  OWNER_ALERT_EMAIL: email.optional(),
  // Builds the reference pages under app/design (specs/002 research R8). Off unless set.
  ENABLE_REFERENCE_PAGE: z.literal('1', message('must be 1 or unset')).optional(),
  // Keys the hash of addresses without an account (specs/006 research R6).
  AUTH_HASH_KEY: secret,
  // What the clock sends to the job route (specs/006 research R10).
  JOBS_SECRET: secret,
  // The local mail catcher. Refused on a live site.
  MAILPIT_URL: url.optional(),
  // The ways of signing in with another account that the pages offer.
  AUTH_PROVIDERS: z
    .string()
    .transform((list, context) => {
      const names = z.array(z.enum(PROVIDERS)).safeParse(list.split(',').map((name) => name.trim()))
      if (names.success) return [...new Set(names.data)]
      context.addIssue(`must be a comma-separated list of ${PROVIDERS.join(', ')}`)
      return z.NEVER
    })
    .default([]),
  TURNSTILE_SECRET_KEY: text.optional(),
  // Believe `x-forwarded-for`. Only behind a proxy of our own that sets it.
  TRUST_PROXY_HEADER: z.literal('1', message('must be 1 or unset')).optional(),
  // Set by Vercel itself to `1`.
  VERCEL: z.string().optional(),
})

export type ClientEnv = z.infer<typeof clientSchema>
export type ServerEnv = z.infer<typeof serverSchema>

/** Cloudflare's published test keys, which accept or refuse everybody. */
const isRobotTestKey = (value: string) => /^[123]x0{20,}[A-F]{2}$/i.test(value.trim())
/** The secrets committed for tests and builds: a short text, repeated. */
const isPlaceholder = (value: string) => /^(.+?)\1+$/.test(value.trim())

/**
 * Rules between keys, as [key, rule]. They read the raw values, because Zod skips checks of a whole object
 * once one key is bad, and every bad key has to be named.
 */
function betweenKeys(set: EnvSource): [string, string][] {
  const broken: [string, string][] = []
  const refuse = (key: string, isBad: (value: string) => boolean, rule: string) => {
    const value = set[key]
    if (value !== undefined && isBad(value)) broken.push([key, rule])
  }
  const need = (key: string, when: string) => {
    if (set[key] === undefined) broken.push([key, `is required ${when}`])
  }

  // Trimmed first, as Zod does: `URL` alone stumbles over a byte order mark or a no-break space.
  if (URL.parse((set.NEXT_PUBLIC_SITE_URL ?? '').trim())?.protocol === 'https:') {
    const live = 'when NEXT_PUBLIC_SITE_URL is https'
    need('RESEND_API_KEY', live)
    need('EMAIL_FROM', live)
    refuse('MAILPIT_URL', () => true, `must be unset ${live}`)
    refuse('AUTH_HASH_KEY', isPlaceholder, `must not be a placeholder ${live}`)
    refuse('JOBS_SECRET', isPlaceholder, `must not be a placeholder ${live}`)
    const sameSecret = (value: string) => value.trim() === set.AUTH_HASH_KEY?.trim()
    refuse('JOBS_SECRET', sameSecret, `must differ from AUTH_HASH_KEY ${live}`)
    refuse('NEXT_PUBLIC_TURNSTILE_SITE_KEY', isRobotTestKey, `must not be a test key ${live}`)
    refuse('TURNSTILE_SECRET_KEY', isRobotTestKey, `must not be a test key ${live}`)
    // Without either, all visitors would share one count, and one of them could lock out the rest.
    if (set.VERCEL !== '1') need('TRUST_PROXY_HEADER', `${live} and the site is not on Vercel`)
  }
  if (set.AUTH_PROVIDERS?.split(',').some((name) => name.trim() === 'apple')) {
    need('NEXT_PUBLIC_APPLE_CLIENT_ID', 'when AUTH_PROVIDERS has apple')
  }
  // Vercel says who is asking in a header of its own; anybody can send the other one (specs/006 research R6).
  if (set.VERCEL === '1') refuse('TRUST_PROXY_HEADER', () => true, 'must be unset on Vercel')
  const robotKeys = ['NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'] as const
  for (const [key, other] of [robotKeys, robotKeys.toReversed()] as [string, string][]) {
    if (set[other] !== undefined) need(key, `with ${other}`)
  }
  return broken
}

function parse<Schema extends z.ZodType>(
  schema: Schema,
  source: EnvSource,
  rules: (set: EnvSource) => [string, string][] = () => [],
): z.output<Schema> {
  // A blank value counts as unset: `.env.example` ships the optional keys present and empty.
  const set = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''))
  const result = schema.safeParse(set)
  const broken = rules(set)
  if (result.success && broken.length === 0) return result.data

  const issues = (result.error?.issues ?? []).map((issue) => [String(issue.path[0]), issue.message])
  throw new Error(
    [...issues, ...broken].map(([key, rule]) => `Invalid configuration: ${key}: ${rule}`).join('\n'),
  )
}

export const parseEnv = (source: EnvSource): ServerEnv => parse(serverSchema, source, betweenKeys)
export const parseClientEnv = (source: EnvSource): ClientEnv => parse(clientSchema, source)
