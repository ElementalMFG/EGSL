import 'server-only'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { z } from 'zod'
import { isDown } from '@/lib/auth/session-cookies'
import { PAGE_HEADER, returnPath, signInAddress } from '@/lib/auth/sign-in-pages'
import { type Access, accessSchema } from '@/lib/auth/types'
import { clientEnv } from '@/lib/env/client'
import { createServerSupabase } from '@/lib/supabase/server'

// Who is asking. Every page, route and server function that is not public begins with requireUser() or
// requireAdmin(); tests/auth/guards.test.ts looks for it. proxy.ts asks before, the database once more after.

export type Person = { id: string; email: string; sessionId: string }

const claimsSchema = z.object({ sub: z.uuid(), session_id: z.uuid(), email: z.string().default('') })

const NOBODY = { access: 'none', person: null } as const
const DOWN = { access: 'down', person: null } as const

/**
 * How far this session has come. For the header and the pages of signing in, which show something in every
 * case. Asked once for each rendering.
 */
export const readAccess = cache(
  async (): Promise<
    { access: Exclude<Access, 'none'>; person: Person } | { access: 'none' | 'down'; person: null }
  > => {
    const supabase = await createServerSupabase()
    // It throws for a cookie that is no session at all.
    const { data, error } = await supabase.auth.getClaims().catch(() => ({ data: null, error: null }))
    if (isDown(error)) return DOWN
    const claims = claimsSchema.safeParse(data?.claims)
    if (!claims.success) return NOBODY

    const answer = await supabase.rpc('my_access')
    if (answer.error) return answer.status === 401 ? NOBODY : DOWN
    const access = accessSchema.safeParse(answer.data)
    if (!access.success) return DOWN
    if (access.data === 'none') return NOBODY
    const { sub: id, email, session_id: sessionId } = claims.data
    return { access: access.data, person: { id, email, sessionId } }
  },
)

async function leadTo(step: '/login' | '/login/admin'): Promise<never> {
  redirect(signInAddress(step, (await headers()).get(PAGE_HEADER), clientEnv.NEXT_PUBLIC_SITE_URL))
}

/** The person who is signed in; everybody else goes to the sign-in page and comes back afterwards. */
export async function requireUser(): Promise<{ id: string; email: string }> {
  const { person } = await readAccess()
  if (!person) return leadTo('/login')
  return { id: person.id, email: person.email }
}

/** An admin with password and app code. A customer gets "page not found", others their next step. */
export async function requireAdmin(): Promise<{ id: string; sessionId: string }> {
  const { access, person } = await readAccess()
  if (!person) return leadTo('/login')
  if (access === 'customer') notFound()
  if (access !== 'admin') return leadTo('/login/admin')
  return { id: person.id, sessionId: person.sessionId }
}

/** The path to return to after signing in: a page of this site, `/customer` when refused (FR-004). */
export const safeNext = (value: unknown): string => returnPath(value, clientEnv.NEXT_PUBLIC_SITE_URL)
