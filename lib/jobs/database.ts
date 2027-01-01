import 'server-only'
import { JobFault } from '@/lib/jobs/fault'
import { createAdminSupabase } from '@/lib/supabase/admin'
import type { Json, Tables } from '@/types/database'

// Everything that jobs and emails need from the database, with the secret key (constitution VII: the sign-in
// module and the route of the timed jobs). The client itself is not handed out.

export type Job = Pick<Tables<'jobs'>, 'id' | 'kind' | 'key' | 'payload' | 'tries'>
export type NewJob = { kind: string; key: string; payload: { [field: string]: Json } }

/** So that a batch stays far below the ten minutes for which its jobs are ours (lib/jobs/run.ts). */
const TIME_LIMIT_MS = 5_000
const CLEAN_UP_LIMIT_MS = 30_000

const limit = (ms = TIME_LIMIT_MS) => AbortSignal.timeout(ms)
const server = () =>
  createAdminSupabase({
    fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? limit() }),
  })

/** The generated types do not know that these parameters of database functions may be null. */
const orNull = (value: string | null) => value as string

type Answer<T> = { data: T; error: null } | { data: unknown; error: { code?: string } }
/** The answer, or a fault with the code of the error: its message can repeat values. */
async function answerOf<T>(what: string, question: PromiseLike<Answer<T>>): Promise<T> {
  const { data, error } = await question
  if (!error) return data as T
  throw new JobFault(
    `the database did not answer: ${what} (${/^\w{1,20}$/.exec(error.code ?? '') ?? 'no code'})`,
  )
}

/** The id, or null when there is a job with this key already. */
export const enqueueJob = ({ kind, key, payload }: NewJob): Promise<number | null> =>
  answerOf(
    'new job',
    server().rpc('enqueue_job', { p_kind: kind, p_key: key, p_payload: payload }).abortSignal(limit()),
  )

/** Takes due jobs for ten minutes, or only the one with this id. */
export const claimJobs = (count: number, id?: number): Promise<Job[]> =>
  answerOf('due jobs', server().rpc('claim_jobs', { p_limit: count, p_id: id }).abortSignal(limit()))

/** Ends a try and returns the state afterwards: see finish_job() in the database. */
export const finishJob = (id: number, tried: number, error: string | null): Promise<string | null> =>
  answerOf(
    'end of a job',
    server()
      .rpc('finish_job', { p_id: id, p_try: tried, p_error: orNull(error) })
      .abortSignal(limit()),
  )

export async function logEmail(
  kind: string,
  userId: string | null,
  result: 'sent' | 'failed',
  providerId: string | null,
): Promise<void> {
  await answerOf(
    'log of emails',
    server()
      .rpc('log_email', {
        p_kind: kind,
        p_user_id: orNull(userId),
        p_result: result,
        p_provider_id: orNull(providerId),
      })
      .abortSignal(limit()),
  )
}

export async function cleanUp(): Promise<void> {
  await answerOf('clean-up', server().rpc('clean_up_sign_in').abortSignal(limit(CLEAN_UP_LIMIT_MS)))
}

/** The confirmed address of this person, or null when there is none any more. */
export async function addressOf(userId: string): Promise<string | null> {
  const { data, error } = await server().auth.admin.getUserById(userId)
  if (error?.code === 'user_not_found') return null
  if (error) throw new JobFault(`the sign-in service did not answer (${error.status ?? 'no status'})`)
  const { user } = data
  return (!user.deleted_at && user.email_confirmed_at && user.email) || null
}

export async function signInEvent(id: number): Promise<{ at: string; device: string | null } | null> {
  const rows = await answerOf<{ at: string; device: string | null }[]>(
    'sign-in event',
    server().from('sign_in_events').select('at, device').eq('id', id).abortSignal(limit()),
  )
  return rows[0] ?? null
}

export async function adminIds(): Promise<string[]> {
  const rows = await answerOf<{ user_id: string }[]>(
    'admins',
    server().from('admin_users').select('user_id').order('user_id').abortSignal(limit()),
  )
  return rows.map(({ user_id }) => user_id)
}

/** A setting that the public does not see, or null while it is missing. */
export async function setting(key: string): Promise<unknown> {
  const rows = await answerOf<{ value: Json }[]>(
    'setting',
    server()
      .from('business_settings')
      .select('value')
      .eq('key', key)
      .eq('status', 'set')
      .abortSignal(limit()),
  )
  return rows[0]?.value ?? null
}
