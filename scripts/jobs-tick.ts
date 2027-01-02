// Runs the jobs that are due, as the clock does on the live site: `npm run jobs:tick`. The site must be running.
// Plain Node runs this file, so: erasable TypeScript only, relative `.ts` imports, no `server-only`.
import { z } from 'zod'
import { parseEnv } from '../lib/env/schema.ts'

type Deps = {
  site: string
  secret: string
  fetch: typeof fetch
  log: (line: string) => void
  logError: (line: string) => void
}

const countsSchema = z.object({ done: z.int(), failed: z.int(), waiting: z.int() })

/** Returns the exit code. The secret is never printed. */
export async function runTick({ site, secret, fetch: request, log, logError }: Deps): Promise<number> {
  let response
  try {
    response = await request(new URL('/api/jobs/tick', site), {
      method: 'POST',
      headers: { authorization: `Bearer ${secret}` },
      // The secret goes to this site and nowhere else.
      redirect: 'error',
    })
  } catch {
    logError(`The site is not running at ${site}. Start it with: npm run dev`)
    return 1
  }
  if (response.status === 401) {
    logError('The site refused: it was started with another JOBS_SECRET. Start it again')
    return 1
  }
  if (!response.ok) {
    logError(`The site answered ${response.status}. Its own log says more`)
    return 1
  }
  const counts = countsSchema.safeParse(await response.json().catch(() => null))
  if (!counts.success) {
    logError(`At ${site} another program answers, not this site`)
    return 1
  }
  const { done, failed, waiting } = counts.data
  log(`Done: ${done}. Failed for good: ${failed}. Tried again later: ${waiting}.`)
  return 0
}

if (import.meta.main) {
  const env = parseEnv(process.env)
  process.exitCode = await runTick({
    site: env.NEXT_PUBLIC_SITE_URL,
    secret: env.JOBS_SECRET,
    fetch,
    log: (line) => console.log(line),
    logError: (line) => console.error(line),
  })
}
