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
})

const serverSchema = clientSchema.extend({
  SUPABASE_SECRET_KEY: text,
  // Required from 011/012.
  STRIPE_SECRET_KEY: prefixed(/^sk_(test|live)_/, 'must start with sk_test_ or sk_live_').optional(),
  STRIPE_WEBHOOK_SECRET: prefixed(/^whsec_/, 'must start with whsec_').optional(),
  // Required from 005.
  RESEND_API_KEY: prefixed(/^re_/, 'must start with re_').optional(),
  EMAIL_FROM: email.optional(),
  OWNER_ALERT_EMAIL: email.optional(),
  // Builds the reference pages under app/design (specs/002 research R8). Off unless set.
  ENABLE_REFERENCE_PAGE: z.literal('1', message('must be 1 or unset')).optional(),
})

export type ClientEnv = z.infer<typeof clientSchema>
export type ServerEnv = z.infer<typeof serverSchema>

function parse<Schema extends z.ZodType>(schema: Schema, source: EnvSource): z.output<Schema> {
  // A blank value counts as unset: `.env.example` ships the optional keys present and empty.
  const set = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''))
  const result = schema.safeParse(set)
  if (result.success) return result.data

  throw new Error(
    result.error.issues
      .map((issue) => `Invalid configuration: ${issue.path.join('.')}: ${issue.message}`)
      .join('\n'),
  )
}

export const parseEnv = (source: EnvSource): ServerEnv => parse(serverSchema, source)
export const parseClientEnv = (source: EnvSource): ClientEnv => parse(clientSchema, source)
