import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { cacheLife } from 'next/cache'
import { z } from 'zod'
import { clientEnv } from '@/lib/env/client'
import type { Database } from '@/types/database'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from './confirmed'

// The public business settings: specs/002 data-model.md PublicSettings, research.md R6.

export { CONFIRMED_NAME, CONFIRMED_TAGLINE }

const phone = z
  .string()
  .regex(/^[0-9 +\-.()]*$/)
  .refine((value) => /^(?:[^0-9]*[0-9]){7,15}[^0-9]*$/.test(value))

/** An `https` address on this site or a subdomain of it, returned in its absolute form. */
const profile = (hostname: RegExp) =>
  z
    .url({ protocol: /^https$/, hostname })
    .transform((value) => new URL(value).href)
    .nullable()
    .catch(null)

// A value that fails its schema counts as missing.
const schemas = {
  name: z.string().trim().min(1).max(100).catch(CONFIRMED_NAME),
  tagline: z.string().trim().min(1).max(200).catch(CONFIRMED_TAGLINE),
  phone: phone.nullable().catch(null),
  email: z.email().nullable().catch(null),
  facebook: profile(/(^|\.)facebook\.com$/),
  instagram: profile(/(^|\.)instagram\.com$/),
}

export type PublicSettings = { [Field in keyof typeof schemas]: z.output<(typeof schemas)[Field]> }

export type PublicSettingsResult = { ok: true; settings: PublicSettings } | { ok: false }

const settingRow = z.object({ key: z.string(), value: z.unknown() })

/** Turns the rows of `public_settings()` into settings. Never throws, whatever it is given. */
export function parsePublicSettings(rows: unknown): PublicSettings {
  const values = new Map<string, unknown>()
  for (const item of Array.isArray(rows) ? rows : []) {
    const row = settingRow.safeParse(item)
    if (row.success) values.set(row.data.key, row.data.value)
  }

  return {
    name: schemas.name.parse(values.get('business.name')),
    tagline: schemas.tagline.parse(values.get('business.tagline')),
    phone: schemas.phone.parse(values.get('contact.phone') ?? null),
    email: schemas.email.parse(values.get('contact.email') ?? null),
    facebook: schemas.facebook.parse(values.get('social.facebook') ?? null),
    instagram: schemas.instagram.parse(values.get('social.instagram') ?? null),
  }
}

const TRIES = 2
const TIME_LIMIT_MS = 3000

/** The settings, at most 5 minutes old. Returns `{ ok: false }` instead of throwing. */
export async function readPublicSettings(): Promise<PublicSettingsResult> {
  'use cache'
  // A failure is returned, not thrown, so it gets this lifetime too and corrects itself.
  cacheLife({ stale: 30, revalidate: 60, expire: 300 })

  // Cookies are not allowed in a cached function, so this is an anonymous client of its own.
  const supabase = createClient<Database>(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  )

  let cause = ''
  for (let attempt = 0; attempt < TRIES; attempt++) {
    // Not the client's `db.timeout`, which stops counting once the headers arrive.
    const { data, error } = await supabase
      .rpc('public_settings')
      .abortSignal(AbortSignal.timeout(TIME_LIMIT_MS))
    // Anything but a list is not an answer from `public_settings()`.
    if (!error && Array.isArray(data)) return { ok: true, settings: parsePublicSettings(data) }
    // Text only: the whole error object can carry request details.
    // A reply that is not JSON has no code, and its whole body as the message.
    cause = error ? [error.code, error.message].filter(Boolean).join(' ').slice(0, 200) : 'not a list'
  }
  console.error(`Reading the public settings failed: ${cause}`)
  return { ok: false }
}
