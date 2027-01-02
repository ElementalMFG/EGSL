import 'server-only'
import { cookies } from 'next/headers'
import { z } from 'zod'
import type { CodeKind } from '@/lib/auth/email-link'
import { seal, type SealPurpose, unseal } from '@/lib/auth/seal'
import { ADDRESS_COOKIE, privateCookie } from '@/lib/auth/session-cookies'
import { serverEnv } from '@/lib/env/server'

// Between asking for an email and typing its code: whom the email went to. In a sealed cookie, because the page
// address must not hold it (specs/006 contracts/pages.md).

/** Longer than the hour of the code: the page can then say that it is too old, and still knows the address. */
const SECONDS = 2 * 3600
const WAIT_MS = 60_000

const PURPOSE: Record<CodeKind, SealPurpose> = {
  sign_in: 'sign_in_address',
  sign_up: 'sign_up_address',
  reset: 'reset_address',
}
const askedSchema = z.object({
  email: z.string(),
  next: z.string().nullable(),
  stay: z.boolean(),
  /** When the email was asked for. */
  at: z.number(),
})
export type Asked = z.infer<typeof askedSchema>

/** Only in Server Actions and route handlers, which can write cookies. */
export async function keepAddress(kind: CodeKind, asked: Omit<Asked, 'at'>): Promise<void> {
  const value: Asked = { ...asked, at: Date.now() }
  const sealed = seal(value, { purpose: PURPOSE[kind], ttlSeconds: SECONDS }, serverEnv.AUTH_HASH_KEY)
  ;(await cookies()).set(ADDRESS_COOKIE, sealed, privateCookie(SECONDS))
}

/** Null when nobody asked in this browser, or for another step. */
export async function askedAddress(kind: CodeKind): Promise<Asked | null> {
  const sealed = (await cookies()).get(ADDRESS_COOKIE)?.value ?? ''
  return unseal(sealed, { purpose: PURPOSE[kind], schema: askedSchema }, serverEnv.AUTH_HASH_KEY)
}

export async function forgetAddress(): Promise<void> {
  ;(await cookies()).set(ADDRESS_COOKIE, '', privateCookie(0))
}

/** How many seconds are left until the page offers to send the email again. */
export const waitOf = ({ at }: Pick<Asked, 'at'>, now = Date.now()): number =>
  Math.ceil(Math.min(WAIT_MS, Math.max(0, at + WAIT_MS - now)) / 1000)
