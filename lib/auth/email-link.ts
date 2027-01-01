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

const kindSchema = z.enum(['sign_in', 'sign_up', 'reset'])
export type CodeKind = z.infer<typeof kindSchema>
/** What a new email needs. Sealed, as a link gets around: nobody reads in it whose address it is. */
const againSchema = z.object({ email: z.string(), kind: kindSchema, next: z.string(), until: z.number() })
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
    token: token.slice(0, 200),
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
  kind: CodeKind
  next: string
  canSendAgain: boolean
  link: string
} | null> {
  const link = unsealLink((await cookies()).get(LINK_COOKIE)?.value ?? '')
  return (
    link && { kind: link.kind, next: link.next, canSendAgain: link.email !== null, link: nameOf(link.token) }
  )
}
