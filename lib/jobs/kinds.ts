import 'server-only'
import { z } from 'zod'
import type { EmailKind, EmailProps } from '@/emails'
import { seal } from '@/lib/auth/seal'
import { trySendEmail } from '@/lib/email/send'
import { serverEnv } from '@/lib/env/server'
import { addressOf, adminIds, cleanUp, type Job, setting, signInEvent } from '@/lib/jobs/database'
import { JobFault } from '@/lib/jobs/fault'

// What each kind of job does. A later feature adds a line to JOB_KINDS; an email also gets its words in emails/.
// A job can run twice, so it must be able to: an email carries the job's key. What a job throws is kept as its
// error, and it is tried again (specs/006 research R10).

type Run = (job: Job) => Promise<void>

const person = z.uuid()

function read<Schema extends z.ZodType>(schema: Schema, { payload }: Job): z.output<Schema> {
  const result = schema.safeParse(payload)
  if (result.success) return result.data
  throw new JobFault('the payload does not fit the kind')
}

async function send<Kind extends JobEmail>(
  { key }: Job,
  kind: Kind,
  to: string,
  userId: string,
  props: EmailProps[Kind],
) {
  const fault = await trySendEmail(kind, to, props, { key, userId })
  if (fault !== null) throw new JobFault(fault)
}

/**
 * An email to the person `user_id`. Somebody who is gone needs none, and the job is done. So it is for somebody who
 * was an admin when the job was made and is none any more, when the email is `forAdmins`.
 */
const toPerson =
  <Kind extends JobEmail, Shape extends z.ZodRawShape>(
    kind: Kind,
    shape: Shape,
    props: (
      payload: z.output<z.ZodObject<Shape>>,
      userId: string,
    ) => EmailProps[Kind] | Promise<EmailProps[Kind]>,
    forAdmins: (payload: z.output<z.ZodObject<Shape>>, userId: string) => boolean = () => false,
  ): Run =>
  async (job) => {
    const { user_id: userId } = read(z.object({ user_id: person }), job)
    const payload = read(z.object(shape), job)
    if (forAdmins(payload, userId) && !(await adminIds()).includes(userId)) return
    const address = await addressOf(userId)
    if (address) await send(job, kind, address, userId, await props(payload, userId))
  }

/** What the sealed link of the email about a new device holds, for the page behind it (research R14). */
export const signOutSchema = z.object({ userId: person })
const SIGN_OUT_SECONDS = 7 * 86_400

function signOutLink(userId: string): string {
  const link = new URL('/auth/signed-out-everywhere', serverEnv.NEXT_PUBLIC_SITE_URL)
  const value: z.input<typeof signOutSchema> = { userId }
  link.searchParams.set(
    'token',
    seal(value, { purpose: 'sign_out_everywhere', ttlSeconds: SIGN_OUT_SECONDS }, serverEnv.AUTH_HASH_KEY),
  )
  return link.href
}

/** In the time zone of the business, or UTC while that is missing or unknown. */
async function timeInWords(at: string): Promise<string> {
  const zone = z.string().safeParse(await setting('business.timezone'))
  const write = (timeZone: string) =>
    new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      timeZone,
    })
      .format(new Date(at))
      // Some versions of the language data put a narrow space before AM and PM.
      .replace(/\u202f/g, ' ')
  try {
    return write(zone.success ? zone.data : 'UTC')
  } catch {
    return write('UTC')
  }
}

const PROVIDERS = { google: 'Google', azure: 'Microsoft', apple: 'Apple' } as const
const provider = z.enum(['google', 'azure', 'apple'])

const always = () => true

/** An admin in an email: the address, which another admin knows, never a name somebody typed. */
const inWords = async (userId: string) => (await addressOf(userId)) ?? 'a person whose account is gone'
const aboutAdmin = { about_user_id: person }
const byAdmin = { ...aboutAdmin, by: z.union([z.literal('server'), person]) }

const adminChange = (kind: 'admin_added' | 'admin_removed' | 'admin_reset') =>
  toPerson(
    kind,
    byAdmin,
    async ({ about_user_id, by }, userId) => ({
      about: await inWords(about_user_id),
      self: about_user_id === userId,
      by: by === 'server' ? 'the command on the server' : await inWords(by),
    }),
    // Who was removed hears of it all the same.
    ({ about_user_id }, userId) => kind !== 'admin_removed' || about_user_id !== userId,
  )

/** Emails with a code are missing on purpose: a code is never stored (FR-025, research R2). */
type JobEmail = Exclude<EmailKind, 'sign_in' | 'sign_up' | 'account_exists' | 'reset'>

export const JOB_KINDS = {
  password_changed: toPerson('password_changed', {}, () => ({})),
  provider_added: toPerson('provider_added', { provider }, (payload) => ({
    provider: PROVIDERS[payload.provider],
  })),
  welcome: toPerson('welcome', {}, () => ({})),
  new_device: toPerson('new_device', { event_id: z.int() }, async ({ event_id }, userId) => {
    const event = await signInEvent(event_id)
    return {
      when: event && (await timeInWords(event.at)),
      device: event?.device ?? null,
      signOutLink: signOutLink(userId),
    }
  }),
  // With `about_user_id` it is about the app codes of an admin, otherwise about the person's own password.
  pause_notice: toPerson(
    'pause_notice',
    { about_user_id: person.optional() },
    async ({ about_user_id: about }, userId) =>
      about ? { of: 'app_code', about: await inWords(about), self: about === userId } : { of: 'password' },
    ({ about_user_id: about }) => about !== undefined,
  ),
  // To the address that was given up, which is stored nowhere else.
  email_changed: async (job) => {
    const { user_id: userId, address } = read(z.object({ user_id: person, address: z.email() }), job)
    await send(job, 'email_changed', address, userId, {})
  },

  admin_added: adminChange('admin_added'),
  admin_removed: adminChange('admin_removed'),
  admin_reset: adminChange('admin_reset'),
  admin_app_changed: toPerson(
    'admin_app_changed',
    { ...aboutAdmin, change: z.enum(['added', 'removed', 'finished']).optional() },
    async ({ about_user_id, change }, userId) => ({
      about: await inWords(about_user_id),
      self: about_user_id === userId,
      change: change ?? null,
    }),
    always,
  ),
  setup_code_dead: toPerson(
    'setup_code_dead',
    aboutAdmin,
    async ({ about_user_id }, userId) => ({
      about: await inWords(about_user_id),
      self: about_user_id === userId,
    }),
    always,
  ),
  email_allowance: toPerson('email_allowance', {}, () => ({}), always),
  provider_key_ends: toPerson(
    'provider_key_ends',
    { provider, ends: z.iso.date() },
    (payload) => ({
      provider: PROVIDERS[payload.provider],
      date: new Date(payload.ends).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' }),
      ended: payload.ends < new Date().toISOString().slice(0, 10),
    }),
    always,
  ),

  clean_up: () => cleanUp(),
} satisfies Record<JobEmail, Run> & Record<string, Run>

/** Runs a job of any kind, as it stands in the database. */
export async function runKind(job: Job): Promise<void> {
  if (!Object.hasOwn(JOB_KINDS, job.kind)) throw new JobFault('unknown kind of job')
  await JOB_KINDS[job.kind as keyof typeof JOB_KINDS](job)
}
