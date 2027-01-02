import 'server-only'
import { isIPv4 } from 'node:net'
import { headers } from 'next/headers'
import { z } from 'zod'
import { addressOf, asServer } from '@/lib/auth/service-client'
import { UNKNOWN_VISITOR } from '@/lib/auth/visitor'
import { serverEnv } from '@/lib/env/server'

// The check against robots on our forms: Cloudflare Turnstile (FR-028, research R8). It never shuts anybody out:
// whoever does not pass has the stricter limits of emails. So every fault here means "not passed", not an error.

const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
const TIME_LIMIT_MS = 5000
const HOUR_MS = 3_600_000

/** Failed tries, or requests for an email, of one visitor in an hour. */
const SUSPICIOUS = 3
/** Emails asked for in a day, by everybody together. */
const BUSY_DAY = 50

/** Cloudflare's tokens have at most 2048 characters. */
const tokenSchema = z.string().trim().min(1).max(2048)
const answerSchema = z.object({ success: z.boolean(), 'error-codes': z.array(z.string()).default([]) })

// Our fault or Cloudflare's. The other codes are about the token, and anybody can cause those.
const FAULTS = ['missing-input-secret', 'invalid-input-secret', 'bad-request', 'internal-error']

/** Names the step and the kind of fault, never a message: it could hold the token or the visitor (FR-025). */
function logFault(step: string, kind: unknown) {
  const word = kind instanceof Error ? kind.name : kind
  console.error(`Robot check: ${step} failed (${/^[\w-]{1,60}$/.test(String(word)) ? word : 'no answer'})`)
}

/**
 * For an action: whether Cloudflare vouches for the token of this form. A token counts once and for five minutes, so
 * ask once for each form that was sent. Passwords go by this alone: their limit is ten wrong ones, when the check is
 * long due, and of many tries at the same moment each would hear that it is not.
 */
export async function passedRobotCheck(form: FormData): Promise<boolean> {
  const secret = serverEnv.TURNSTILE_SECRET_KEY
  const response = tokenSchema.safeParse(form.get('cf-turnstile-response')).data
  if (!secret || !response) return false
  const ip = addressOf(await headers())
  try {
    const answer = await fetch(CHECK, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // Of an IPv6 visitor we know only the network (visitor.ts), which is not the address Cloudflare saw.
      body: JSON.stringify({
        secret,
        response,
        ...(isIPv4(ip) && ip !== UNKNOWN_VISITOR ? { remoteip: ip } : {}),
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    })
    // A wrong secret key can come with a status of its own, and then the body says so.
    const said = answerSchema.safeParse(await answer.json().catch(() => null)).data
    const fault = said?.['error-codes'].find((code) => FAULTS.includes(code))
    if (fault || !answer.ok || !said) logFault('asking Cloudflare', fault ?? answer.status)
    return answer.ok && said?.success === true
  } catch (error) {
    logFault('asking Cloudflare', error)
    return false
  }
}

/**
 * For an action that sends an email: whether the full limits count, because the check was not due or was passed. It is
 * decided here at the press, and when nobody can say, it counts as due. Of many requests at the same moment each can
 * hear that it is not due, also without a token: those have the full limits, which the database holds, and no more.
 */
export async function robotCheckSettled(form: FormData): Promise<boolean> {
  return (await passedRobotCheck(form)) || (await isDue()) === false
}

/**
 * For a page and the answers of its forms: whether they show the check to this visitor. When the database does not
 * say, they do not: without a token the stricter limits count anyway.
 */
export async function showsRobotCheck(): Promise<boolean> {
  return (await isDue()) === true
}

/** Whether this visitor has to be checked. Null when nobody can say: without keys, or without the database. */
async function isDue(): Promise<boolean | null> {
  if (!serverEnv.TURNSTILE_SECRET_KEY) return null
  const ip = addressOf(await headers())
  try {
    const server = asServer(ip)
    const recent = () =>
      server
        .from('sign_in_events')
        .select('id')
        .eq('ip', ip)
        .gte('at', new Date(Date.now() - HOUR_MS).toISOString())
        .limit(SUSPICIOUS)
    const [failed, emails, today] = await Promise.all([
      // `open` counts as wrong until the result is known, as for the pauses.
      recent().neq('kind', 'email_request').in('result', ['open', 'wrong']),
      // Also those that were refused.
      recent().eq('kind', 'email_request'),
      server.rpc('email_requests_today'),
    ])
    const faults = [failed, emails, today].filter(({ error }) => error)
    for (const { status } of faults) logFault('counting', status)
    const due =
      (failed.data?.length ?? 0) >= SUSPICIOUS ||
      (emails.data?.length ?? 0) >= SUSPICIOUS ||
      (today.data ?? 0) >= BUSY_DAY
    return due || (faults.length > 0 ? null : false)
  } catch (error) {
    logFault('counting', error)
    return null
  }
}
