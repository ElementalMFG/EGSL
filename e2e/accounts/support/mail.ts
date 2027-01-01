import { expect } from '@playwright/test'
import { z } from 'zod'
import { JOBS_SECRET, localStack, SITE_URL } from './stack.ts'

const searchSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) })
const messageSchema = z
  .object({ Subject: z.string(), Text: z.string(), HTML: z.string() })
  .transform(({ Subject, Text, HTML }) => ({ subject: Subject, text: Text, html: HTML }))
export type Mail = z.output<typeof messageSchema>

async function read(path: string): Promise<unknown> {
  const response = await fetch(new URL(path, localStack().MAILPIT_URL))
  if (!response.ok) throw new Error(`The mail catcher answered ${response.status}`)
  return response.json()
}

/** The ids of the emails to this address, newest first. */
async function idsOf(to: string, kind?: string): Promise<string[]> {
  const query = [`to:"${to}"`, ...(kind ? [`tag:"${kind}"`] : [])].join(' ')
  const found = searchSchema.parse(await read(`/api/v1/search?query=${encodeURIComponent(query)}`))
  return found.messages.map(({ ID }) => ID)
}

export const mailCount = async (to: string, kind?: string) => (await idsOf(to, kind)).length

/**
 * The newest email to this address; waits until there is one. `kind` is the tag that lib/email/send.ts gives
 * an email in the mail catcher.
 */
export async function lastMail(to: string, kind?: string): Promise<Mail> {
  await expect
    .poll(() => mailCount(to, kind), { message: `an email to ${to}${kind ? ` of the kind ${kind}` : ''}` })
    .toBeGreaterThan(0)
  const [id = ''] = await idsOf(to, kind)
  return messageSchema.parse(await read(`/api/v1/message/${id}`))
}

/** Runs every job that is due, as the clock does every five minutes. */
export async function runJobs(): Promise<void> {
  const response = await fetch(new URL('/api/jobs/tick', SITE_URL), {
    method: 'POST',
    headers: { authorization: `Bearer ${JOBS_SECRET}` },
  })
  if (!response.ok) throw new Error(`The jobs were not run: ${response.status}`)
}
