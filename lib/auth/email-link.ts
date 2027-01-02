import 'server-only'
import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { seal, unseal } from '@/lib/auth/seal'
import type { CookieChange } from '@/lib/auth/session'
import { privateCookie } from '@/lib/auth/session-cookies'
import { isBelow, returnPath } from '@/lib/auth/sign-in-pages'
import { serverEnv } from '@/lib/env/server'

// The link in an email with a code, from requestCode() to the press on /auth/confirm (specs/006 research R2, R14).

const PAGE = '/auth/confirm'
export const LINK_COOKIE = 'eg-link'
/** For how long an opened link waits for the press. */
const OPENED_SECONDS = 86_400
/** For how long a link can send a new one. */
const AGAIN_SECONDS = 7 * 86_400

const codeKinds = ['sign_in', 'sign_up', 'reset'] as const
/** The emails that people ask for themselves, with a code beside the link. */
export type CodeKind = (typeof codeKinds)[number]
const kindSchema = z.enum([...codeKinds, 'new_address'])
/** What a new email needs. Sealed, as a link gets around: nobody reads in it whose address it is. */
const againSchema = z.object({
  email: z.string(),
  kind: z.enum(codeKinds),
  next: z.string(),
  until: z.number(),
})
const openedSchema = z.object({
  token: z.string(),
  kind: kindSchema,
  next: z.string(),
  email: z.string().nullable(),
  /** Until when the address may be used, however late the link was opened. */
  until: z.number(),
})

export function emailLink(
  token: string,
  { email, kind, next }: Omit<z.infer<typeof againSchema>, 'until'>,
): string {
  const link = new URL(PAGE, serverEnv.NEXT_PUBLIC_SITE_URL)
  const again = seal(
    { email, kind, next, until: Date.now() + AGAIN_SECONDS * 1000 } satisfies z.infer<typeof againSchema>,
    { purpose: 'link_address', ttlSeconds: AGAIN_SECONDS },
    serverEnv.AUTH_HASH_KEY,
  )
  for (const [name, value] of Object.entries({ token, kind, next, again })) link.searchParams.set(name, value)
  return link.href
}

/** For proxy.ts: the cookie that takes an opened link over, so that it leaves the address. Null without one. */
export function keepLink({ pathname, searchParams }: URL): CookieChange | null {
  const token = searchParams.get('token')
  if (token === null || pathname !== PAGE) return null
  const again = unseal(
    searchParams.get('again') ?? '',
    { purpose: 'link_address', schema: againSchema },
    serverEnv.AUTH_HASH_KEY,
  )
  const value: z.infer<typeof openedSchema> = {
    token: token.slice(0, 1500),
    ...(again ?? {
      email: null,
      until: 0,
      kind: kindSchema.safeParse(searchParams.get('kind')).data ?? 'sign_in',
      next: returnPath(searchParams.get('next'), serverEnv.NEXT_PUBLIC_SITE_URL),
    }),
  }
  return {
    name: LINK_COOKIE,
    value: seal(value, { purpose: 'link_token', ttlSeconds: OPENED_SECONDS }, serverEnv.AUTH_HASH_KEY),
    options: privateCookie(OPENED_SECONDS),
  }
}

export const isLinkPage = (pathname: string): boolean => isBelow(pathname, PAGE)

function unsealLink(cookie: string): z.infer<typeof openedSchema> | null {
  const link = unseal(cookie, { purpose: 'link_token', schema: openedSchema }, serverEnv.AUTH_HASH_KEY)
  return link && { ...link, email: Date.now() < link.until ? link.email : null }
}

/** Names a link without giving it away. */
const nameOf = (token: string) => createHash('sha256').update(token).digest('base64url').slice(0, 22)

/**
 * The opened link with its token, so only for lib/auth/service.ts. `shown` is the name of the link whose page the
 * person pressed a button on. There is one cookie for all tabs, and another website can open a link to an account of
 * its own in a second one: then it is `other`.
 */
export function pressedLink(cookie: string, shown: string): z.infer<typeof openedSchema> | 'other' | null {
  const link = unsealLink(cookie)
  return link && nameOf(link.token) !== shown ? 'other' : link
}

/**
 * For the page: the link that this browser opened. Null when there is none, or when it was opened a day ago. The forms
 * send `link` along, for signInWithLink() and sendNewLink().
 */
export async function openedLink(): Promise<{
  kind: z.infer<typeof kindSchema>
  next: string
  canSendAgain: boolean
  link: string
  /** Of a link that changes the address: the new one, to be seen before the press. */
  newEmail: string | null
} | null> {
  const link = unsealLink((await cookies()).get(LINK_COOKIE)?.value ?? '')
  return (
    link && {
      kind: link.kind,
      next: link.next,
      canSendAgain: link.email !== null,
      link: nameOf(link.token),
      newEmail: link.kind === 'new_address' ? (newAddressOf(link.token)?.newEmail ?? null) : null,
    }
  )
}

// The two links that are ours alone: what they may do stands sealed in them, and the service knows nothing of them.

/** A change of address that staff began. Only the new mailbox has it, so having it proves the mailbox. */
const newAddressSchema = z.object({
  userId: z.uuid(),
  actorId: z.uuid(),
  oldEmail: z.string(),
  newEmail: z.string(),
})
type NewAddress = z.infer<typeof newAddressSchema>
const NEW_ADDRESS_SECONDS = 3600

export function newAddressLink(change: NewAddress): string {
  const link = new URL(PAGE, serverEnv.NEXT_PUBLIC_SITE_URL)
  const options = { purpose: 'new_address', ttlSeconds: NEW_ADDRESS_SECONDS } as const
  link.searchParams.set('token', seal(change, options, serverEnv.AUTH_HASH_KEY))
  link.searchParams.set('kind', 'new_address')
  return link.href
}
export const newAddressOf = (token: string): NewAddress | null =>
  unseal(token, { purpose: 'new_address', schema: newAddressSchema }, serverEnv.AUTH_HASH_KEY)

const signOutSchema = z.object({ userId: z.uuid() })
const SIGN_OUT_SECONDS = 7 * 86_400

/** For the emails about a new device and a changed password (research R14). It can only sign out, until it ends. */
export function signOutLink(userId: string): string {
  const link = new URL('/auth/signed-out-everywhere', serverEnv.NEXT_PUBLIC_SITE_URL)
  const options = { purpose: 'sign_out_everywhere', ttlSeconds: SIGN_OUT_SECONDS } as const
  link.searchParams.set('token', seal({ userId }, options, serverEnv.AUTH_HASH_KEY))
  return link.href
}
/** The person whom this link signs out. */
export const signOutPerson = (token: string): string | null =>
  unseal(token, { purpose: 'sign_out_everywhere', schema: signOutSchema }, serverEnv.AUTH_HASH_KEY)?.userId ??
  null
