import { beforeEach, expect, it, vi } from 'vitest'

// 006 T040: what the account page shows (FR-015, US6 scenario 4).

const answers = vi.hoisted(() => new Map<string, { data: unknown; error: unknown }>())
const asked = vi.hoisted(() => [] as unknown[][])
const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => ({
    auth: { getUser },
    // The table of the settings is for admins only.
    rpc: (name: string) => ({
      eq: (_: string, key: string) => ({ maybeSingle: async () => answers.get(`${name} ${key}`) }),
    }),
    from: (table: string) => {
      const answer = async () => answers.get(table) ?? { data: null, error: null }
      const query: Record<string, unknown> = {
        maybeSingle: answer,
        then: (done: (value: unknown) => void) => void answer().then(done),
      }
      for (const step of ['select', 'eq', 'in', 'order', 'limit'])
        query[step] = (...given: unknown[]) => {
          asked.push([table, step, ...given])
          return query
        }
      return query
    },
  }),
}))
const { readMyAccount } = await import('@/lib/auth/my-account')

const ME = '00000000-0000-4000-8000-000000000001'
const at = '2027-01-01T20:05:00Z'

beforeEach(() => {
  asked.length = 0
  getUser.mockResolvedValue({
    data: { user: { identities: [{ provider: 'email' }, { provider: 'azure' }], factors: [] } },
    error: null,
  })
  answers.set('customers', { data: { name: null, password_set_at: null }, error: null })
  answers.set('public_settings business.timezone', { data: { value: 'America/Denver' }, error: null })
  answers.set('sign_in_events', {
    data: [
      { id: 2, at, kind: 'azure', result: 'ok', device: 'Chrome on Windows' },
      { id: 1, at, kind: 'link', result: 'wrong', device: null },
    ],
    error: null,
  })
})

it('has the name, the ways and the sign-ins in words', async () => {
  expect(await readMyAccount(ME)).toEqual({
    name: null,
    hasPassword: false,
    needsAppCode: false,
    ways: ['Code or link by email', 'Microsoft'],
    signIns: [
      {
        id: 2,
        when: 'Jan 1, 2027, 1:05 PM MST',
        how: 'Microsoft',
        device: 'Chrome on Windows',
        result: 'Signed in',
      },
      {
        id: 1,
        when: 'Jan 1, 2027, 1:05 PM MST',
        how: 'Link from an email',
        device: 'Unknown',
        result: 'Wrong',
      },
    ],
  })
})

it('asks only for sign-ins of this person, also for an admin, who may read all', async () => {
  await readMyAccount(ME)
  expect(asked).toContainEqual(['customers', 'eq', 'id', ME])
  const events = asked.filter(([table]) => table === 'sign_in_events')
  expect(events).toContainEqual(['sign_in_events', 'eq', 'user_id', ME])
  expect(events).toContainEqual(['sign_in_events', 'in', 'result', ['ok', 'wrong', 'paused']])
  expect(events).toContainEqual([
    'sign_in_events',
    'in',
    'kind',
    ['password', 'code', 'link', 'google', 'azure'],
  ])
  expect(events).toContainEqual(['sign_in_events', 'limit', 20])
})

it('knows who has a password, and who needs an app code for a new one', async () => {
  answers.set('customers', { data: { name: 'Test', password_set_at: at }, error: null })
  getUser.mockResolvedValue({
    data: { user: { identities: [], factors: [{ status: 'verified' }] } },
    error: null,
  })
  expect(await readMyAccount(ME)).toMatchObject({
    name: 'Test',
    hasPassword: true,
    needsAppCode: true,
    ways: ['Code or link by email', 'Password'],
  })
})

it('is null when something does not answer', async () => {
  answers.set('sign_in_events', { data: null, error: { code: '57014' } })
  expect(await readMyAccount(ME)).toBeNull()
  getUser.mockResolvedValue({ data: { user: null }, error: { status: 500 } })
  expect(await readMyAccount(ME)).toBeNull()
})
