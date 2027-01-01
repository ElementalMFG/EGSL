import type { Job, NewJob } from '@/lib/jobs/database'

// The list of jobs with the rules of supabase/migrations/20270101073927_jobs_named_try.sql, on a clock of its
// own. tests 100 (pgTAP) and tests/db/parallel.test.ts hold the real one.

const MINUTE = 60_000
const PAUSES = [1, 5, 30, 120, 720].map((minutes) => minutes * MINUTE)
const LOCK = 10 * MINUTE

export type Row = Job & {
  state: 'waiting' | 'running' | 'done' | 'failed'
  due: number
  error: string | null
}

export function fakeDatabase() {
  const rows: Row[] = []
  const database = {
    rows,
    now: Date.parse('2027-01-01T12:00:00Z'),
    /** Every claim, as the number of jobs it gave. */
    claims: [] as number[],
    log: [] as unknown[][],
    people: new Map<string, string>(),
    admins: [] as string[],
    events: new Map<number, { at: string; device: string | null }>(),
    settings: {} as Record<string, unknown>,
    cleaned: 0,

    enqueueJob: async ({ kind, key, payload }: NewJob): Promise<number | null> => {
      if (rows.some((row) => row.key === key)) return null
      const id = rows.length + 1
      rows.push({ id, kind, key, payload, tries: 0, state: 'waiting', due: database.now, error: null })
      return id
    },
    claimJobs: async (limit: number, id?: number): Promise<Job[]> => {
      const due = rows
        .filter((row) => ['waiting', 'running'].includes(row.state) && row.due <= database.now)
        .filter((row) => id === undefined || row.id === id)
        .toSorted((a, b) => a.due - b.due || a.id - b.id)
        .slice(0, limit)
      for (const row of due)
        Object.assign(row, { state: 'running', tries: row.tries + 1, due: database.now + LOCK })
      database.claims.push(due.length)
      return due.map(({ id: jobId, kind, key, payload, tries }) => ({ id: jobId, kind, key, payload, tries }))
    },
    finishJob: async (id: number, tried: number, error: string | null): Promise<string | null> => {
      const row = rows.find((one) => one.id === id)
      if (!row) return null
      if (row.state !== 'running' || row.tries !== tried) return row.state
      const pause = PAUSES[row.tries - 1]
      row.error = error
      row.state = error === null ? 'done' : pause === undefined ? 'failed' : 'waiting'
      if (row.state === 'waiting') row.due = database.now + pause!
      return row.state
    },
    logEmail: async (...row: unknown[]) => void database.log.push(row),
    cleanUp: async () => void database.cleaned++,
    addressOf: async (userId: string) => database.people.get(userId) ?? null,
    signInEvent: async (id: number) => database.events.get(id) ?? null,
    adminIds: async () => database.admins,
    setting: async (key: string): Promise<unknown> => database.settings[key] ?? null,
  }
  return database
}
