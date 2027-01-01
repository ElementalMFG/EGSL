import 'server-only'
import { z } from 'zod'
import { adminIds, claimJobs, enqueueJob, finishJob, type Job, setting } from '@/lib/jobs/database'
import { faultWords } from '@/lib/jobs/fault'
import { runKind } from '@/lib/jobs/kinds'

// The runner of the list of jobs (specs/006 research R10). The database decides what is due, when a job is tried
// again and when it is given up; two runners at once never get the same job.

/** At the slowest, with every time limit used up, a batch takes under four minutes; its lock lasts ten. */
const BATCH = 5
/** No new batch after this long. What is left waits for the next tick. */
const RUN_MS = 30_000

/** One try of one job. Returns its state afterwards, or null when that could not be written down. */
async function tryJob(job: Job): Promise<string | null> {
  let error: string | null = null
  try {
    await runKind(job)
  } catch (fault) {
    error = faultWords(fault)
    console.error(`Job ${job.id} (${job.kind}), try ${job.tries}: ${error}`)
  }
  try {
    return await finishJob(job.id, job.tries, error)
  } catch (fault) {
    // It comes back when its lock ends. Resend then knows the key of its email and sends no second one, but only
    // for 24 hours: whoever starts a job again later than that can send its email twice.
    console.error(`Job ${job.id} (${job.kind}) was not closed: ${faultWords(fault)}`)
    return null
  }
}

/** Runs up to `limit` due jobs. `waiting` are those that will be tried again. */
export async function runDueJobs(limit: number): Promise<{ done: number; failed: number; waiting: number }> {
  const counts = { done: 0, failed: 0, waiting: 0 }
  const endsAt = performance.now() + RUN_MS
  for (let left = limit; left > 0 && performance.now() < endsAt;) {
    const jobs = await claimJobs(Math.min(BATCH, left))
    if (jobs.length === 0) break
    for (const job of jobs) {
      const state = await tryJob(job)
      counts[state === 'done' || state === 'failed' ? state : 'waiting']++
    }
    left -= jobs.length
  }
  return counts
}

/**
 * Runs one job that somebody waits for, before its turn: `after(() => runJob(id))`. Null when it is not due or
 * another runner has it. Does not throw: the next tick takes what was not done here.
 */
export async function runJob(id: number): Promise<string | null> {
  try {
    const [job] = await claimJobs(1, id)
    return job ? await tryJob(job) : null
  } catch (fault) {
    console.error(`Job ${id} was not run: ${faultWords(fault)}`)
    return null
  }
}

const DAY_MS = 86_400_000
/** The setting `auth.provider_key_ends`: the last day of each provider's key, such as {"azure": "2027-06-01"}. */
const keyEndsSchema = z.record(z.string(), z.unknown())
const keyEndSchema = z.tuple([z.enum(['google', 'azure']), z.iso.date()])

/** Makes the jobs that depend only on the time. Their keys name the hour or the month, so a second call adds none. */
export async function makeTimedJobs(): Promise<void> {
  const now = new Date().toISOString()
  await enqueueJob({ kind: 'clean_up', key: `clean_up:${now.slice(0, 13)}`, payload: {} })

  const ends = keyEndsSchema.safeParse((await setting('auth.provider_key_ends')) ?? {})
  // Each by itself: a typing mistake at one provider must not silence the warning for another.
  const entries = Object.entries(ends.data ?? {}).map((entry) => keyEndSchema.safeParse(entry).data)
  if (!ends.success || entries.includes(undefined)) {
    console.error('The setting auth.provider_key_ends has an entry that is no provider with a date')
  }
  const lastDay = new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10)
  const due = entries.filter((entry) => entry !== undefined).filter(([, day]) => day <= lastDay)
  if (due.length === 0) return
  for (const userId of await adminIds()) {
    for (const [provider, day] of due) {
      await enqueueJob({
        kind: 'provider_key_ends',
        key: `provider_key_ends:${provider}:${day}:${now.slice(0, 7)}:${userId}`,
        payload: { user_id: userId, provider, ends: day },
      })
    }
  }
}
