import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { connect, type Connection } from './psql.ts'

// specs/006-auth-and-access T013 (SC-004, SC-006): calls at the same moment, over real connections. pgTAP
// has only one. What these tests write is committed, so each works with people of its own and deletes them.

const HELPER = new URL('../../supabase/tests/database/support/sign_in.psql', import.meta.url)
const DOMAIN = 'parallel.example.test'

let owner: Connection
const open: Connection[] = []

const connections = (count: number) =>
  Array.from({ length: count }, () => {
    const connection = connect()
    open.push(connection)
    return connection
  })

/** A connection in the role of the sign-in service. */
function asService(): Connection {
  const connection = connect('supabase_auth_admin')
  open.push(connection)
  return connection
}
/** The first column of the answer, or the SQLSTATE. */
const answerOf = (connection: Connection, sql: string): Promise<string> =>
  connection.query(sql).then(
    (rows) => rows[0] ?? '',
    (error: Error) => error.message,
  )
/** Starts a statement and comes back when it waits for a lock. */
async function startWaiting(connection: Connection, sql: string): Promise<{ answer: Promise<string> }> {
  const [pid] = await connection.query('select pg_backend_pid()')
  const answer = answerOf(connection, sql)
  await expect
    .poll(() => owner.query(`select wait_event_type from pg_stat_activity where pid = ${pid}`), {
      timeout: 60_000,
    })
    .toEqual(['Lock'])
  return { answer }
}

/**
 * Runs one statement on each connection, all at the same moment of the database's clock. `commit` ends the
 * open transaction of each directly after its statement: the next one may be waiting for it.
 */
async function atOnce(
  statements: [Connection, string][],
  { commit = false } = {},
): Promise<PromiseSettledResult<string[]>[]> {
  // Connected first, as that takes the longest.
  await Promise.all(statements.map(([connection]) => connection.query('select 1')))
  const [moment] = await owner.query("select clock_timestamp() + interval '300 milliseconds'")
  return Promise.allSettled(
    statements.map(async ([connection, sql]) => {
      await connection.query(`do $$ begin perform pg_sleep_until('${moment}'); end $$`)
      const answer = connection.query(sql)
      if (commit) void connection.query('commit')
      return answer
    }),
  )
}
/** The first column of each answer, or the SQLSTATE, sorted. */
const answers = (results: PromiseSettledResult<string[]>[]) =>
  results
    .map((result) =>
      result.status === 'fulfilled' ? (result.value[0] ?? '') : (result.reason as Error).message,
    )
    .toSorted()
const times = (count: number, value: string) => Array.from({ length: count }, () => value)

async function makePerson(confirmed = true, address = `${randomUUID()}@${DOMAIN}`): Promise<string> {
  const id = randomUUID()
  // Company sign-on accounts may share an address; the service keeps all others unique.
  await owner.query(`insert into auth.users (id, email, email_confirmed_at, created_at, is_sso_user)
    values ('${id}', '${address}', ${confirmed ? 'now()' : 'null'}, now(), true)`)
  return id
}

/** A finished admin with a registered session that has a fresh code. */
async function makeAdmin(): Promise<{ id: string; session: string; app: string }> {
  const id = await makePerson()
  const [session] = await owner.query(`select tests.as_admin('${id}')`)
  const [app] = await owner.query(`update public.admin_sessions set fresh_code_at = clock_timestamp()
    where session_id = '${session}' returning factor_id`)
  if (!session || !app) throw new Error('The admin has no session')
  return { id, session, app }
}
/** Opens a transaction as this admin with their own token. */
async function actAs(connection: Connection, admin: { id: string; session: string }): Promise<void> {
  await connection.query('begin')
  await connection.query(`select tests.sign_in('${admin.id}', 'aal2', '${admin.session}')`)
}

async function cleanUp(): Promise<void> {
  await owner.query(`do $$ begin
    alter table public.admin_users disable trigger keep_last_admin;
    delete from public.jobs where kind = 'parallel'
       or payload ->> 'user_id' in (select id::text from auth.users where email like '%@${DOMAIN}')
       or payload ->> 'about_user_id' in (select id::text from auth.users where email like '%@${DOMAIN}');
    delete from public.email_log where kind = 'parallel';
    delete from public.sign_in_events where device = 'parallel' or ip <<= '192.0.2.0/24';
    delete from auth.users where email like '%@${DOMAIN}';
    alter table public.admin_users enable trigger keep_last_admin;
  end $$`)
}

beforeAll(async () => {
  owner = connect()
  // The same helper as in pgTAP. There a rollback removes it, here afterAll().
  await owner.query('drop schema if exists tests cascade')
  await owner.query(readFileSync(HELPER, 'utf8'))
  await cleanUp()
  const [others] = await owner.query(
    'select count(*) from public.admin_users where setup_done_at is not null',
  )
  if (others !== '0') {
    throw new Error('These tests need a database without a finished admin: npx supabase db reset')
  }
})
afterEach(async () => {
  await Promise.all(open.splice(0).map((connection) => connection.close()))
  await cleanUp()
})
afterAll(async () => {
  await owner.query('drop schema if exists tests cascade')
  await owner.close()
})

describe('signing in', () => {
  it('counts 20 wrong tries at once as 20', async () => {
    const results = await atOnce(
      connections(20).map((connection) => [
        connection,
        `select decision from public.sign_in_gate('password', sha256('${DOMAIN}'), null, '192.0.2.77', null)`,
      ]),
    )
    // Five are let through, and all are written.
    expect(answers(results)).toEqual([...times(5, 'ok'), ...times(15, 'paused')])
    expect(
      await owner.query(`select result, count(*) from public.sign_in_events
        where host(ip) = '192.0.2.77' group by 1 order by 1`),
    ).toEqual(['open|5', 'paused|15'])
  })

  it('counts the tries of one visitor for many addresses at once', async () => {
    const results = await atOnce(
      connections(20).map((connection, n) => [
        connection,
        // Two for each address, so that both locks are waited for.
        `select decision from public.sign_in_gate('password', sha256('${DOMAIN} ${Math.floor(n / 2)}'), null,
          '192.0.2.78', null, true)`,
      ]),
    )
    expect(answers(results)).toEqual([...times(10, 'ok'), ...times(10, 'paused_visitor')])
  })

  it('does not stand in the way of deleting the person who signs in', async () => {
    const id = await makePerson()
    const [event] = await owner.query(`select event_id from public.sign_in_gate('password',
      sha256('${id}'), '${id}', '192.0.2.77', null)`)
    const [deletion, result] = connections(2) as [Connection, Connection]
    // What a deletion does first. Then the result comes, and has to wait.
    await deletion.query('begin')
    await deletion.query(`select 1 from auth.users where id = '${id}' for update`)
    const [pid] = await result.query('select pg_backend_pid()')
    const answer = result
      .query(`select public.sign_in_result(${event}, 'ok', '${id}', 'parallel', sha256('mark'))`)
      .catch((reason: unknown) => (reason as Error).message)
    await expect
      .poll(() => owner.query(`select cardinality(pg_blocking_pids(${pid}))`), { timeout: 60_000 })
      .toEqual(['1'])

    await deletion.query(`delete from auth.users where id = '${id}'`)
    await deletion.query('commit')
    // A success of nobody is refused, and the try stays open: it counts as wrong.
    expect(await answer).toBe('22023')
    expect(
      await owner.query(`select result, user_id is null from public.sign_in_events where id = ${event}`),
    ).toEqual(['open|t'])
  })

  it('tells at most three people when one visitor pauses six at once', async () => {
    const people = await Promise.all(Array.from({ length: 6 }, () => makePerson()))
    await owner.query(`insert into public.sign_in_events (kind, result, user_id, address_hash, ip, at)
      select 'password', 'wrong', p::uuid, sha256(p::bytea), '192.0.2.77', clock_timestamp()
        from unnest(array['${people.join("','")}']) p, generate_series(1, 5)`)
    const results = await atOnce(
      connections(6).map((connection, n) => [
        connection,
        `select decision from public.sign_in_gate('password', sha256('${people[n]}'), '${people[n]}',
          '192.0.2.77', null)`,
      ]),
    )
    expect(answers(results)).toEqual(times(6, 'paused'))
    expect(
      await owner.query(`select count(*) from public.jobs
        where kind = 'pause_notice' and payload ->> 'user_id' in ('${people.join("','")}')`),
    ).toEqual(['3'])
  })

  it('gives one row the address when two people confirm it at once', async () => {
    const address = `${randomUUID()}@${DOMAIN}`
    const people = [await makePerson(false, address), await makePerson(false, address)]
    const results = await atOnce(
      connections(2).map((connection, n) => [
        connection,
        `update auth.users set email_confirmed_at = now() where id = '${people[n]}'`,
      ]),
    )
    expect(answers(results)).toEqual(['', ''])
    expect(
      await owner.query(`select email from public.customers
        where id in ('${people.join("','")}') order by email nulls last`),
    ).toEqual([address, ''])
  })

  it('takes an app code once', async () => {
    const { app } = await makeAdmin()
    const use = () =>
      atOnce(
        connections(8).map((connection) => [
          connection,
          `select public.use_app_code('${app}', sha256('code'))`,
        ]),
      )
    expect(answers(await use())).toEqual([...times(7, 'f'), 't'])
    // The same digits again, long after: the old row has to go first, and still only one gets through.
    await owner.query("update public.admin_used_codes set used_at = now() - interval '1 hour'")
    expect(answers(await use())).toEqual([...times(7, 'f'), 't'])
  })

  it('registers a session once', async () => {
    const { id, session, app } = await makeAdmin()
    await owner.query(`delete from public.admin_sessions where session_id = '${session}'`)
    const results = await atOnce(
      connections(8).map((connection) => [
        connection,
        `select public.register_admin_session('${id}', '${session}', '${app}')`,
      ]),
    )
    expect(answers(results)).toEqual([...times(7, 'f'), 't'])
  })

  it('counts every wrong set-up code and tells of the end once', async () => {
    const id = await makePerson()
    await owner.query(`insert into public.admin_users (user_id) values ('${id}')`)
    await owner.query(`select public.reset_admin_apps('${id}')`)
    const session = randomUUID()
    await owner.query(
      `insert into auth.sessions (id, user_id, created_at) values ('${session}', '${id}', now())`,
    )
    await owner.query(`insert into auth.mfa_amr_claims
      (id, session_id, created_at, updated_at, authentication_method)
      values (gen_random_uuid(), '${session}', now(), now(), 'password')`)
    const results = await atOnce(
      connections(12).map((connection) => [
        connection,
        `select public.accept_setup_code('${id}', '${session}', 'WRONG')`,
      ]),
    )
    expect(answers(results)).toEqual(times(12, 'f'))
    expect(await owner.query(`select tries from public.admin_setup where user_id = '${id}'`)).toEqual(['5'])
    expect(
      await owner.query(`select count(*) from public.jobs
        where kind = 'setup_code_dead' and payload ->> 'about_user_id' = '${id}'`),
    ).toEqual(['1'])
  })
})

describe('the admin who stays', () => {
  const finished = () =>
    owner.query(`select count(*) from public.admin_users where setup_done_at is not null`)

  it('leaves one of two admins who remove each other', async () => {
    const admins = [await makeAdmin(), await makeAdmin()] as const
    const both = connections(2)
    await Promise.all(both.map((connection, n) => actAs(connection, admins[n === 0 ? 0 : 1])))
    const results = await atOnce(
      both.map((connection, n) => [
        connection,
        `select public.revoke_admin('${admins[n === 0 ? 1 : 0].id}')`,
      ]),
      { commit: true },
    )
    // The slower one is no admin any more when its turn comes.
    expect(answers(results)).toEqual(['', '42501'])
    expect(await finished()).toEqual(['1'])
  })

  it('leaves one when both accounts are deleted at once', async () => {
    const admins = [await makeAdmin(), await makeAdmin()]
    const results = await atOnce(
      connections(2).map((connection, n) => [
        connection,
        `delete from auth.users where id = '${admins[n]?.id}'`,
      ]),
    )
    expect(answers(results)).toEqual(['', '55000'])
    expect(await finished()).toEqual(['1'])
  })

  it('keeps one app when an admin removes both at once', async () => {
    const { id, session, app } = await makeAdmin()
    const second = randomUUID()
    const [other] = await owner.query(`select factor_id from public.admin_apps
      where user_id = '${id}' and factor_id <> '${app}'`)
    // Opened with the other app, each session removes the app of the other one.
    await owner.query(`insert into auth.sessions (id, user_id, created_at, aal, factor_id)
      values ('${second}', '${id}', now(), 'aal2', '${other}')`)
    await owner.query(`insert into public.admin_sessions (session_id, user_id, factor_id, fresh_code_at)
      values ('${second}', '${id}', '${other}', clock_timestamp())`)
    const results = await atOnce(
      connections(2).map((connection, n) => [
        connection,
        n === 0
          ? `select public.remove_admin_app('${id}', '${session}', '${other}')`
          : `select public.remove_admin_app('${id}', '${second}', '${app}')`,
      ]),
    )
    // The session of the slower one went with its app.
    expect(answers(results)).toEqual(['', '42501'])
    expect(await owner.query(`select count(*) from public.admin_apps where user_id = '${id}'`)).toEqual(['1'])
  })

  it('finishes a set-up once when both apps are added at once', async () => {
    const id = await makePerson()
    const session = randomUUID()
    const apps = [randomUUID(), randomUUID()]
    await owner.query(`insert into public.admin_users (user_id) values ('${id}')`)
    await owner.query(
      `insert into auth.sessions (id, user_id, created_at) values ('${session}', '${id}', now())`,
    )
    await owner.query(`insert into auth.mfa_amr_claims
      (id, session_id, created_at, updated_at, authentication_method)
      values (gen_random_uuid(), '${session}', now(), now(), 'password')`)
    await owner.query(`insert into public.admin_setup
      (user_id, code_hash, expires_at, accepted_at, accepted_session_id)
      values ('${id}', sha256('x'), now() + interval '1 hour', now(), '${session}')`)
    for (const app of apps) {
      await owner.query(`insert into auth.mfa_factors
        (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
        values ('${app}', '${id}', '${app}', 'totp', 'verified', now(), now(), 'x')`)
    }
    const results = await atOnce(
      connections(2).map((connection, n) => [
        connection,
        `select public.add_admin_app('${id}', '${session}', '${apps[n]}', 'App ${n}')`,
      ]),
    )
    expect(answers(results)).toEqual(['', ''])
    expect(await finished()).toEqual(['1'])
    expect(
      await owner.query(`select count(*) from public.jobs
        where kind = 'admin_app_changed' and payload ->> 'user_id' = '${id}'`),
    ).toEqual(['1'])
  })

  it('makes one change with one fresh code', async () => {
    const admin = await makeAdmin()
    const others = [await makeAdmin(), await makeAdmin()]
    const both = connections(2)
    await Promise.all(both.map((connection) => actAs(connection, admin)))
    const results = await atOnce(
      both.map((connection, n) => [connection, `select public.revoke_admin('${others[n]?.id}')`]),
      { commit: true },
    )
    expect(answers(results)).toEqual(['', '42501'])
    expect(await finished()).toEqual(['2'])
  })
})

describe('a changed password', () => {
  const told = (id: string) =>
    owner.query(`select payload from public.jobs where kind = 'password_changed'
      and payload ->> 'user_id' = '${id}'`)

  it('is told in the transaction of the sign-in service, in its own role', async () => {
    const id = await makePerson()
    const service = asService()
    expect(await service.query('select current_user')).toEqual(['supabase_auth_admin'])
    await service.query('begin')
    await service.query(`update users set encrypted_password = 'a' where id = '${id}'`)
    await service.query('rollback')
    expect(await told(id)).toEqual([])
    await service.query(`update users set encrypted_password = 'a' where id = '${id}'`)
    expect(await told(id)).toEqual([`{"user_id": "${id}"}`])
    expect(
      await owner.query(`select password_set_at is not null from public.customers where id = '${id}'`),
    ).toEqual(['t'])
    await expect(service.query('select public.follow_password()')).rejects.toThrow('42501')
  })

  it('leaves no mark of a sign-in that is being written down at that moment', async () => {
    const id = await makePerson()
    const [browser] = connections(1) as [Connection]
    const service = asService()
    const [event] = await owner.query(`select event_id from public.sign_in_gate('password',
      sha256('${id}'), '${id}', '192.0.2.77', null)`)
    await browser.query('begin')
    await browser.query(
      `select public.sign_in_result(${event}, 'ok', '${id}', 'parallel', sha256('mark ${id}'))`,
    )
    // The change must be waiting before the sign-in is committed.
    const change = await startWaiting(service, `update users set encrypted_password = 'a' where id = '${id}'`)
    await browser.query('commit')
    expect(await change.answer).toBe('')
    expect(await owner.query(`select count(*) from public.browser_marks where user_id = '${id}'`)).toEqual([
      '0',
    ])
  })
})

describe('one order of locks', () => {
  /** One more session, and a mark: what a change of the password deletes as well. */
  async function addTraces(id: string): Promise<void> {
    await owner.query(
      `insert into auth.sessions (id, user_id, created_at) values (gen_random_uuid(), '${id}', now())`,
    )
    await owner.query(
      `insert into public.browser_marks (mark_hash, user_id) values (sha256('${id}'), '${id}')`,
    )
  }

  type Case = { id: string; sql: string; answer: string | RegExp; session?: string }
  const cases: Record<string, () => Promise<Case>> = {
    change_customer_email: async () => {
      const id = await makePerson()
      const sql = `select public.change_customer_email('${id}', '${id}', 'before@${DOMAIN}')`
      return { id, sql, answer: '' }
    },
    sign_out_everywhere: async () => {
      const { id } = await makeAdmin()
      return { id, sql: `select public.sign_out_everywhere('${id}')`, answer: '' }
    },
    reset_admin_apps: async () => {
      const { id } = await makeAdmin()
      return { id, sql: `select public.reset_admin_apps('${id}')`, answer: /^[A-Z0-9]{12}$/ }
    },
    revoke_admin: async () => {
      const { id } = await makeAdmin()
      return { id, sql: `select public.revoke_admin('${id}')`, answer: '' }
    },
    accept_setup_code: async () => {
      const id = await makePerson()
      const session = randomUUID()
      await owner.query(`insert into public.admin_users (user_id) values ('${id}')`)
      const [code] = await owner.query(`select public.reset_admin_apps('${id}')`)
      await owner.query(
        `insert into auth.sessions (id, user_id, created_at) values ('${session}', '${id}', now())`,
      )
      await owner.query(`insert into auth.mfa_amr_claims
        (id, session_id, created_at, updated_at, authentication_method)
        values (gen_random_uuid(), '${session}', now(), now(), 'password')`)
      const sql = `select public.accept_setup_code('${id}', '${session}', '${code}')`
      return { id, sql, answer: 't', session }
    },
    remove_admin_app: async () => {
      const { id, session, app } = await makeAdmin()
      const [other] = await owner.query(`select factor_id from public.admin_apps
        where user_id = '${id}' and factor_id <> '${app}'`)
      const sql = `select public.remove_admin_app('${id}', '${session}', '${other}')`
      return { id, sql, answer: '', session }
    },
    add_admin_app: async () => {
      const { id, session } = await makeAdmin()
      const app = randomUUID()
      await owner.query(`insert into auth.mfa_factors
        (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
        values ('${app}', '${id}', '${app}', 'totp', 'verified', now(), now(), 'x')`)
      const sql = `select public.add_admin_app('${id}', '${session}', '${app}', 'Third')`
      return { id, sql, answer: '' }
    },
    grant_admin: async () => {
      const id = await makePerson()
      const sql = `select setup_code from public.grant_admin('${await addressOf(id)}')`
      return { id, sql, answer: /^[A-Z0-9]{12}$/ }
    },
    'a changed password': async () => {
      const id = await makePerson()
      return { id, sql: `update auth.users set encrypted_password = 'b' where id = '${id}'`, answer: '' }
    },
    'a deleted account': async () => {
      const { id } = await makeAdmin()
      return { id, sql: `delete from auth.users where id = '${id}'`, answer: '' }
    },
    sign_in_gate: async () => {
      const id = await makePerson()
      return { id, sql: gate(id), answer: 'ok' }
    },
    sign_in_result: async () => {
      const id = await makePerson()
      const [row] = await owner.query(gate(id))
      const sql = `select public.sign_in_result(${row?.split('|')[1]}, 'ok', '${id}', 'parallel', sha256('${id}'))`
      return { id, sql, answer: 'f' }
    },
    register_admin_session: async () => {
      const { id, app } = await makeAdmin()
      const session = randomUUID()
      await owner.query(`insert into auth.sessions (id, user_id, created_at, updated_at, aal, factor_id)
        values ('${session}', '${id}', now(), now(), 'aal2', '${app}')`)
      await owner.query(`insert into auth.mfa_amr_claims
        (id, session_id, created_at, updated_at, authentication_method)
        select gen_random_uuid(), '${session}', now(), now(), unnest(array['password', 'totp'])`)
      return { id, sql: `select public.register_admin_session('${id}', '${session}', '${app}')`, answer: 't' }
    },
  }
  const addressOf = async (id: string) =>
    (await owner.query(`select email from auth.users where id = '${id}'`))[0]
  const gate = (id: string) =>
    `select * from public.sign_in_gate('app_code', null, '${id}', '192.0.2.77', sha256('${id}'))`

  it.each([
    'change_customer_email',
    'sign_out_everywhere',
    'reset_admin_apps',
    'revoke_admin',
    'accept_setup_code',
    'remove_admin_app',
    'grant_admin',
  ])('%s and a changed password do not stop each other', async (name) => {
    await makeAdmin()
    const { id, sql, answer, session } = await cases[name]!()
    await addTraces(id)
    const [connection] = connections(1) as [Connection]
    // As the sign-in service does it: the person and, by our trigger, the marks, then the other sessions.
    const service = asService()
    await service.query('begin')
    await service.query(`update users set encrypted_password = 'a' where id = '${id}'`)
    const change = await startWaiting(connection, sql)
    await service.query(`delete from sessions where user_id = '${id}' and id::text <> '${session ?? 'none'}'`)
    await service.query('commit')
    expect(await change.answer).toMatch(answer === '' ? /^$/ : answer)
  })

  it.each(['reset_admin_apps', 'revoke_admin', 'remove_admin_app', 'add_admin_app'])(
    '%s and the deletion of the same admin do not stop each other',
    async (name) => {
      await makeAdmin()
      const { id, sql, answer } = await cases[name]!()
      const [holder, connection] = connections(2) as [Connection, Connection]
      const service = asService()
      // Both wait, the change first. Then both go on.
      await holder.query('begin')
      await holder.query('select public.lock_admins()')
      const change = await startWaiting(connection, sql)
      const deletion = await startWaiting(service, `delete from users where id = '${id}'`)
      await holder.query('commit')
      expect(await change.answer).toMatch(answer === '' ? /^$/ : answer)
      expect(await deletion.answer).toBe('')
      expect(await owner.query(`select count(*) from auth.users where id = '${id}'`)).toEqual(['0'])
    },
  )

  // A new function that takes these locks must have a case above, or be a part of one.
  it('has a case for every function that takes the locks', async () => {
    const parts = [
      'begin_admin_change',
      'follow_password',
      'keep_last_admin',
      'lock_person',
      'start_admin_setup',
    ]
    const functions = await owner.query(`select proname from pg_proc
      where pronamespace = 'public'::regnamespace
        and prosrc ~ '(lock_person|lock_admins|begin_admin_change|start_admin_setup)\\s*\\(|sign_in:marks'
        -- It only names lock_admins() in a comment.
        and proname <> 'tell_admins' order by proname collate "C"`)
    expect(functions).toEqual(
      [...Object.keys(cases).filter((name) => !name.includes(' ')), ...parts].toSorted(),
    )
  })

  /**
   * Two changes to one person, while a third transaction holds lock_admins() and the marks. The first change
   * waits with what it has locked already; then comes the second. If the first took its locks in another order,
   * each now has what the other wants. So every change must be the first one once with every other.
   */
  describe('in pairs', () => {
    const names = Object.keys(cases)
    let holder: Connection
    let pool: Connection[] = []
    let pids: string[] = []
    // Of its own, as opening so many takes longer than the tests.
    beforeAll(async () => {
      holder = connect()
      pool = Array.from({ length: 2 * names.length }, () => connect())
      pids = (await Promise.all(pool.map((c) => c.query('select pg_backend_pid()')))).flat()
    })
    afterAll(() => Promise.all([holder, ...pool].map((connection) => connection.close())))

    it.each(names)('%s first, then any other', async (first) => {
      await makeAdmin()
      const pairs: { name: string; one: Case; other: string }[] = []
      for (const name of names) {
        const one = await cases[first]!()
        pairs.push({ name, one, other: await onPerson(name, one.id) })
      }
      const ids = pairs.map(({ one }) => one.id).join()
      const ended = new Set<number>()
      const start = (n: number, sql: string) => answerOf(pool[n]!, sql).finally(() => ended.add(n))
      /** Until each of these waits for a lock or has its answer. */
      const settle = (numbers: number[]) =>
        expect
          .poll(
            async () => {
              const waiting = await owner.query(
                "select pid from pg_stat_activity where wait_event_type = 'Lock'",
              )
              return numbers.filter((n) => !ended.has(n) && !waiting.includes(pids[n]!))
            },
            { timeout: 60_000 },
          )
          .toEqual([])

      await holder.query('begin')
      const answers: Promise<string>[] = []
      try {
        await holder.query(`select public.lock_admins(),
          (select count(pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || id, 0)))
             from unnest('{${ids}}'::text[]) id)`)
        pairs.forEach(({ one }, n) => answers.push(start(n, one.sql)))
        await settle(pairs.map((_pair, n) => n))
        pairs.forEach(({ other }, n) => answers.push(start(pairs.length + n, other)))
        await settle(pairs.map((_pair, n) => pairs.length + n))
      } finally {
        await holder.query('commit')
      }

      const found = await Promise.all(answers)
      const stopped = pairs.filter((_pair, n) => [found[n], found[pairs.length + n]].includes('40P01'))
      expect(stopped.map(({ name }) => name)).toEqual([])
      // The first one succeeds. The second may find that the person has changed.
      for (const [n, { name, one }] of pairs.entries()) {
        const answer = found[n]?.split('|')[0]
        // The gate waits for the marks before it names the person, who is gone by then.
        if (first === 'sign_in_gate' && name === 'a deleted account' && answer === '23503') continue
        expect(answer, `${first}, then ${name}`).toMatch(one.answer === '' ? /^$/ : one.answer)
      }
    })
  })
  /** The same change to a person who may be in no state for it. */
  async function onPerson(name: string, id: string): Promise<string> {
    const any = randomUUID()
    const event = async () => (await owner.query(gate(id)))[0]?.split('|')[1]
    const statements: Record<string, () => string | Promise<string>> = {
      change_customer_email: () =>
        `select public.change_customer_email('${id}', '${id}', 'before@${DOMAIN}')`,
      sign_out_everywhere: () => `select public.sign_out_everywhere('${id}')`,
      reset_admin_apps: () => `select public.reset_admin_apps('${id}')`,
      revoke_admin: () => `select public.revoke_admin('${id}')`,
      accept_setup_code: () => `select public.accept_setup_code('${id}', '${any}', 'WRONG')`,
      remove_admin_app: () => `select public.remove_admin_app('${id}', '${any}', '${any}')`,
      add_admin_app: () => `select public.add_admin_app('${id}', '${any}', '${any}', 'Any')`,
      grant_admin: async () => `select setup_code from public.grant_admin('${await addressOf(id)}')`,
      'a changed password': () => `update auth.users set encrypted_password = 'c' where id = '${id}'`,
      'a deleted account': () => `delete from auth.users where id = '${id}'`,
      sign_in_gate: () => gate(id),
      sign_in_result: async () =>
        `select public.sign_in_result(${await event()}, 'ok', '${id}', 'parallel', sha256('${id}'))`,
      register_admin_session: () => `select public.register_admin_session('${id}', '${any}', '${any}')`,
    }
    return statements[name]!()
  }

  it.each([
    ['belongs to nobody', "email = 'moved-' || email", 'no auth user with that email'],
    ['belongs to somebody else', "email = 'moved-' || email", 'no auth user with that email'],
    ['is not confirmed', 'email_confirmed_at = null', 'that email address is not confirmed'],
  ])('grant_admin looks again when it has the lock: the address %s', async (now, change, message) => {
    const id = await makePerson()
    const other = await makePerson()
    const address = await addressOf(id)
    const [service, connection] = connections(2) as [Connection, Connection]
    await connection.query(`create function pg_temp.grant_says(address text) returns text language plpgsql as $$
      begin perform public.grant_admin(address); return 'granted'; exception when others then return sqlerrm; end $$`)
    await service.query('begin')
    await service.query(`update auth.users set ${change} where id = '${id}'`)
    if (now === 'belongs to somebody else') {
      await service.query(`update auth.users set email = '${address}' where id = '${other}'`)
    }
    const grant = await startWaiting(connection, `select pg_temp.grant_says('${address}')`)
    await service.query('commit')
    expect(await grant.answer).toBe(message)
    expect(
      await owner.query(`select count(*) from public.admin_users where user_id in ('${id}', '${other}')`),
    ).toEqual(['0'])
  })

  it.each(['gate', 'result'])('a reset sees an app code whose %s is being written down', async (step) => {
    const { id } = await makeAdmin()
    const [browser, connection] = connections(2) as [Connection, Connection]
    const gate = `select event_id from public.sign_in_gate('app_code', null, '${id}', '192.0.2.77', null)`
    const result = (event: string | undefined) =>
      `select public.sign_in_result(${event}, 'ok', '${id}', 'parallel', sha256('${id}'))`
    let event: string | undefined
    if (step === 'result') [event] = await owner.query(gate)
    await browser.query('begin')
    if (step === 'gate') [event] = await browser.query(gate)
    else await browser.query(result(event))
    const reset = await startWaiting(connection, `select public.reset_admin_apps('${id}')`)
    await browser.query('commit')
    expect(await reset.answer).toMatch(/^[A-Z0-9]{12}$/)
    if (step === 'gate') await owner.query(result(event))
    expect(
      await owner.query(`select count(*) from public.browser_marks where user_id = '${id}' and by_app_code`),
    ).toEqual(['0'])
  })
})

describe('jobs and emails', () => {
  it('never gives one job to two runners', async () => {
    // Older than anything else that may wait.
    await owner.query(`select count(public.enqueue_job('parallel', 'parallel:' || gen_random_uuid(), '{}',
      now() - interval '10 years')) from generate_series(1, 40)`)
    const results = await atOnce(
      connections(4).map((connection) => [connection, 'select id from public.claim_jobs(10)']),
    )
    const taken = results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []))
    expect(taken).toHaveLength(40)
    expect(new Set(taken).size).toBe(40)
  })

  it('counts emails at once from 1 to N', async () => {
    const [before] = await owner.query('select public.emails_sent_today(now())')
    const results = await atOnce(
      connections(12).map((connection) => [
        connection,
        `select public.log_email('parallel', null, 'sent', null) - ${before}`,
      ]),
    )
    expect(
      answers(results)
        .map(Number)
        .toSorted((a, b) => a - b),
    ).toEqual(Array.from({ length: 12 }, (_, n) => n + 1))
  })
})

describe('emails about the own account', () => {
  // As many as the person causes at once: three are told, and the history has all.
  it.each(['new_device', 'password_changed', 'provider_added'])(
    'tells of %s three times a day',
    async (kind) => {
      const id = await makePerson()
      const statements: Record<string, (n: number) => string | Promise<string>> = {
        new_device: async (n) => {
          const [event] = await owner.query(`select event_id from public.sign_in_gate('password',
          sha256('${id}'), '${id}', '192.0.2.77', null)`)
          return `select public.sign_in_result(${event}, 'ok', '${id}', 'parallel', sha256('${id} ${n}'))`
        },
        password_changed: (n) => `update auth.users set encrypted_password = '${n}' where id = '${id}'`,
        provider_added: (n) => `insert into auth.identities (provider_id, user_id, provider, identity_data)
        values ('${id} ${n}', '${id}', 'google', '{"email": "x@${DOMAIN}", "email_verified": true}')`,
      }
      const pool = connections(8)
      const all: [Connection, string][] = []
      for (const [n, connection] of pool.entries()) all.push([connection, await statements[kind]!(n)])
      const results = await atOnce(all)
      expect(results.filter(({ status }) => status === 'rejected')).toEqual([])
      expect(
        await owner.query(`select count(*) from public.jobs
        where kind = '${kind}' and payload ->> 'user_id' = '${id}'`),
      ).toEqual(['3'])
    },
  )
})

describe('emails that strangers ask for', () => {
  it('keeps the last fifteen of the day when 20 visitors ask at once', async () => {
    // Up to 80 of the 100 that the seed allows, with what is there already.
    await owner.query(`insert into public.email_log (kind, result)
      select 'parallel', 'sent' from generate_series(1, 80 - public.email_requests_today())`)
    const results = await atOnce(
      connections(20).map((connection, n) => [
        connection,
        `select public.email_gate('sign_in', sha256('parallel ${n}'), '192.0.2.${n + 1}', false)`,
      ]),
    )
    expect(answers(results)).toEqual([...times(5, 'ok'), ...times(15, 'used_up')])
  })
})

describe('repairing customers', () => {
  it('does not stand in the way of a deletion', async () => {
    const id = await makePerson()
    await owner.query(`update public.customers set email = 'wrong@${DOMAIN}' where id = '${id}'`)
    const [deletion, repair] = connections(2) as [Connection, Connection]
    // What a deletion does first. The repair must neither wait for it nor hold what the deletion needs next.
    await deletion.query('begin')
    await deletion.query(`select 1 from auth.users where id = '${id}' for update`)
    await repair.query('begin')
    await repair.query("set local statement_timeout = '3s'")
    await repair.query('select public.repair_customers()')
    await deletion.query("set local lock_timeout = '3s'")
    await deletion.query(`delete from auth.users where id = '${id}'`)
    await deletion.query('commit')
    await repair.query('commit')
    expect(await owner.query(`select count(*) from public.customers where id = '${id}'`)).toEqual(['0'])
  })
})
