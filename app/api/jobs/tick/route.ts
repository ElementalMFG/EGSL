import { createHash, timingSafeEqual } from 'node:crypto'
import { serverEnv } from '@/lib/env/server'
import { faultWords } from '@/lib/jobs/fault'
import { makeTimedJobs, runDueJobs } from '@/lib/jobs/run'

// The clock calls this every five minutes (specs/006 research R10). Two calls at once do no harm.

/** In seconds. A run ends by itself long before. */
export const maxDuration = 300

const MOST_JOBS = 100
const NEVER_KEPT = { 'Cache-Control': 'private, no-store' }

const digest = (text: string) => createHash('sha256').update(text).digest()

/** Hashed first: the comparison needs equal lengths, and so its time tells nothing, not even the length. */
const isTheClock = (request: Request) =>
  timingSafeEqual(
    digest(request.headers.get('authorization') ?? ''),
    digest(`Bearer ${serverEnv.JOBS_SECRET}`),
  )

export async function POST(request: Request): Promise<Response> {
  if (!isTheClock(request)) return new Response(null, { status: 401, headers: NEVER_KEPT })
  try {
    await makeTimedJobs()
  } catch (error) {
    // What is due already does not wait for it.
    console.error(`The timed jobs were not made: ${faultWords(error)}`)
  }
  try {
    return Response.json(await runDueJobs(MOST_JOBS), { headers: NEVER_KEPT })
  } catch (error) {
    console.error(`The jobs were not run: ${faultWords(error)}`)
    return new Response(null, { status: 503, headers: NEVER_KEPT })
  }
}
