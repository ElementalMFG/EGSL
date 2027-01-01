import 'server-only'
import { Resend } from 'resend'
import { z } from 'zod'
import { type EmailKind, type EmailProps, renderEmail } from '@/emails'
import { serverEnv } from '@/lib/env/server'
import { logEmail } from '@/lib/jobs/database'
import { faultWords, JobFault } from '@/lib/jobs/fault'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'
import { readPublicSettings } from '@/lib/settings/public-settings'

// The one way to send an email (specs/006 research R2, R11). Emails with a code are sent at once, by
// lib/auth/service.ts, and never again; all others are jobs (lib/jobs/kinds.ts).

const TIME_LIMIT_MS = 10_000

type Email = {
  kind: EmailKind
  key: string
  from: { name: string; email: string }
  to: string
  replyTo: string | null
  subject: string
  html: string
  text: string
}
/** Hands an email over and returns its id there. Throws a JobFault when it was not taken. */
type WayOut = (email: Email) => Promise<string | null>

const throughResend =
  (apiKey: string): WayOut =>
  async ({ key, from, to, replyTo, subject, html, text }) => {
    const { data, error } = await new Resend(apiKey).emails.send(
      {
        from: `"${from.name}" <${from.email}>`,
        to,
        subject,
        html,
        text,
        ...(replyTo && { replyTo }),
      },
      { idempotencyKey: key, signal: AbortSignal.timeout(TIME_LIMIT_MS) },
    )
    if (!error) return data.id
    // Resend keeps only the keys of emails it has taken. So this one went out before, and only a detail
    // differs now, such as the time in a sealed link.
    if (error.name === 'invalid_idempotent_request') return null
    throw new JobFault(`Resend: ${/^[a-z_]{1,60}$/.exec(error.name) ?? 'an unknown error'}`)
  }

const catcherAnswer = z.object({ ID: z.string() })

/** The tag lets the account flows find an email by its kind (e2e/accounts/support/mail.ts). */
const intoCatcher =
  (address: string): WayOut =>
  async ({ kind, from, to, replyTo, subject, html, text }) => {
    const response = await fetch(new URL('/api/v1/send', address), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        From: { Name: from.name, Email: from.email },
        To: [{ Email: to }],
        ...(replyTo && { ReplyTo: [{ Email: replyTo }] }),
        Subject: subject,
        HTML: html,
        Text: text,
        Tags: [kind],
      }),
      signal: AbortSignal.timeout(TIME_LIMIT_MS),
    })
    if (!response.ok) throw new JobFault(`the mail catcher answered ${response.status}`)
    return catcherAnswer.parse(await response.json()).ID
  }

/** Never both: with a mail catcher nothing leaves this computer. */
function wayOut(): { send: WayOut; from: string } {
  const { MAILPIT_URL, RESEND_API_KEY, EMAIL_FROM } = serverEnv
  if (MAILPIT_URL) return { send: intoCatcher(MAILPIT_URL), from: EMAIL_FROM ?? 'site@example.test' }
  if (RESEND_API_KEY && EMAIL_FROM) return { send: throughResend(RESEND_API_KEY), from: EMAIL_FROM }
  throw new JobFault('sending email is not set up: it needs RESEND_API_KEY and EMAIL_FROM, or MAILPIT_URL')
}

/** Without what would end the name or begin a line in the header of an email. */
const asSenderName = (name: string) =>
  name
    .replace(/[\p{Cc}"\\<>]+/gu, ' ')
    .replace(/ +/g, ' ')
    .trim() || CONFIRMED_NAME

/**
 * Sends one email and writes down the attempt, without the address. An email that could not be sent is `failed`;
 * only a site on which nothing can send throws. `key` names the event: with the same one again, within a day,
 * Resend sends nothing twice.
 */
export async function sendEmail<Kind extends EmailKind>(
  kind: Kind,
  to: string,
  props: EmailProps[Kind],
  { key, userId = null }: { key: string; userId?: string | null },
): Promise<'sent' | 'failed'> {
  const { send, from } = wayOut()
  let result: 'sent' | 'failed' = 'failed'
  let providerId: string | null = null
  try {
    const read = await readPublicSettings()
    const { name, phone, email } = read.ok
      ? read.settings
      : { name: CONFIRMED_NAME, phone: null, email: null }
    const written = await renderEmail(kind, props, {
      name,
      phone,
      email,
      siteUrl: serverEnv.NEXT_PUBLIC_SITE_URL,
    })
    providerId = await send({
      ...written,
      kind,
      key,
      to,
      from: { name: asSenderName(name), email: from },
      replyTo: email,
    })
    result = 'sent'
  } catch (error) {
    console.error(`An email was not sent (${kind}): ${faultWords(error)}`)
  }
  // Whatever happens here, the email went out or did not.
  await logEmail(kind, userId, result, providerId).catch((error: unknown) =>
    console.error(`An email was not written down (${kind}, ${result}): ${faultWords(error)}`),
  )
  return result
}
