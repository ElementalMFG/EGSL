import { randomUUID } from 'node:crypto'
import { mailCount } from './support/mail.ts'
import { asServer, makePerson } from './support/people.ts'
import { JOBS_SECRET, SITE_URL } from './support/stack.ts'
import { expect, test } from './support/test.ts'

// The list of jobs with the real site, database and mail catcher (006 T022, FR-024). The notice about a paused
// password is used, because it does not count towards the emails that strangers may ask for in a day.

const KIND = 'pause_notice'
const tick = (
  headers: Record<string, string> = { authorization: `Bearer ${JOBS_SECRET}` },
  method = 'POST',
) => fetch(new URL('/api/jobs/tick', SITE_URL), { method, headers })

async function addJob(kind: string, payload: Record<string, string>): Promise<number> {
  const { data, error } = await asServer().rpc('enqueue_job', {
    p_kind: kind,
    p_key: `flow:${randomUUID()}`,
    p_payload: payload,
  })
  if (error) throw error
  return data
}
async function jobs(ids: number[]) {
  const { data, error } = await asServer()
    .from('jobs')
    .select('state, tries, last_error')
    .in('id', ids)
    .order('id')
  if (error) throw error
  return data
}

test('only the clock gets in', async () => {
  const id = await addJob(KIND, { user_id: randomUUID() })
  for (const headers of [{}, { authorization: 'Bearer wrong' }] as Record<string, string>[]) {
    const response = await tick(headers)
    expect(response.status).toBe(401)
    expect(await response.text()).toBe('')
  }
  expect((await tick(undefined, 'GET')).status).toBe(405)
  expect(await jobs([id])).toEqual([{ state: 'waiting', tries: 0, last_error: null }])
})

test('two ticks at once send each email once', async () => {
  const { id, email } = await makePerson()
  const made: number[] = []
  for (let n = 0; n < 6; n++) made.push(await addJob(KIND, { user_id: id }))
  const unknown = await addJob('no_such_kind', {})
  const gone = await addJob(KIND, { user_id: randomUUID() })

  const answers = await Promise.all([tick(), tick()])
  for (const answer of answers) {
    expect(answer.status).toBe(200)
    expect(answer.headers.get('cache-control')).toContain('no-store')
    expect(await answer.json()).toEqual({
      done: expect.any(Number),
      failed: expect.any(Number),
      waiting: expect.any(Number),
    })
  }
  const done = { state: 'done', tries: 1, last_error: null }
  expect(await jobs(made)).toEqual(made.map(() => done))
  // Somebody who is gone needs no email.
  expect(await jobs([gone])).toEqual([done])
  expect(await jobs([unknown])).toEqual([{ state: 'waiting', tries: 1, last_error: 'unknown kind of job' }])

  // Nothing is due any more, so a third one sends nothing.
  expect((await tick()).status).toBe(200)
  expect(await mailCount(email)).toBe(made.length)
  expect(await mailCount(email, KIND)).toBe(made.length)
  const { data: log } = await asServer().from('email_log').select('kind, result').eq('user_id', id)
  expect(log).toEqual(made.map(() => ({ kind: KIND, result: 'sent' })))
})
