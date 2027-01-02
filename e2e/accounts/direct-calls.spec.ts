import type { APIResponse, Page } from '@playwright/test'
import type { AuthError } from '@supabase/supabase-js'
import { bringSession } from './support/browser.ts'
import { idList, sql } from './support/database.ts'
import { mailCount } from './support/mail.ts'
import {
  addAdmin,
  appList,
  changeForm,
  confirmChange,
  field,
  heading,
  opener,
  rowOf,
  setupCodeIn,
} from './support/pages.ts'
import {
  asServer,
  asStranger,
  deleteLater,
  linkSession,
  makeAdmin,
  makePerson,
  newEmail,
  type Person,
  signIn,
} from './support/people.ts'
import { expect, test } from './support/test.ts'

// 006 T024: the trial of research R1, kept as a test (FR-029). Who calls the sign-in service past our site has
// only the public key. Right passwords and real addresses must not help there. What our own forms do on the
// same service is in admin.spec.ts.

type Call = (
  client: ReturnType<typeof asStranger>,
  given: { confirmed: Person; waiting: Person; unknown: string },
) => Promise<{ error: AuthError | null }>

/** Every call that opens a session, makes an account or sends an email. */
const CALLS: Record<string, Call> = {
  'sign in with the right password': ({ auth }, { confirmed: { email, password } }) =>
    auth.signInWithPassword({ email, password }),
  register: ({ auth }, { unknown: email, confirmed: { password } }) => auth.signUp({ email, password }),
  'reset a password': ({ auth }, { confirmed: { email } }) => auth.resetPasswordForEmail(email),
  'ask for a code or link': ({ auth }, { confirmed: { email } }) =>
    auth.signInWithOtp({ email, options: { shouldCreateUser: false } }),
  'register by a code or link': ({ auth }, { unknown: email }) => auth.signInWithOtp({ email }),
  'ask for the confirmation again': ({ auth }, { waiting: { email } }) =>
    auth.resend({ type: 'signup', email }),
}

/** Makes one call with real people of its own, and says what became of it. */
async function outcome(client: ReturnType<typeof asStranger>, call: Call) {
  const unknown = newEmail()
  const [confirmed, waiting] = await Promise.all([makePerson(), makePerson({ confirmed: false })])
  const { error } = await call(client, { confirmed, waiting, unknown })
  const session = (await client.auth.getSession()).data.session !== null
  const accounts = await sql(`select id from auth.users where email = '${unknown}'`)
  accounts.forEach(deleteLater)
  const emails = await Promise.all([confirmed.email, waiting.email, unknown].map((to) => mailCount(to)))
  return {
    answer: error?.code ?? 'ok',
    session,
    account: accounts.length > 0,
    emails: emails.reduce((sum, count) => sum + count),
  }
}

for (const [name, call] of Object.entries(CALLS)) {
  test(`nobody can ${name} past our site, and our server can`, async () => {
    const refused = { answer: 'captcha_failed', session: false, account: false, emails: 0 }
    const direct = await Promise.all([1, 2, 3, 4].map(() => outcome(asStranger(), call)))
    expect(direct).toEqual([refused, refused, refused, refused])

    // The control: the very same call is right in itself, and only the key of our server makes the difference.
    const ours = await outcome(asServer(), call)
    expect(ours.answer).toBe('ok')
    // The service itself never sends an email, whoever asks (research R2).
    expect(ours.emails).toBe(0)
    expect(ours.session).toBe(name === 'sign in with the right password')
    expect(ours.account).toBe(name.startsWith('register'))
  })
}

test('a link that our server makes signs its person in', async () => {
  const person = await makePerson()
  expect((await linkSession(person)).user.id).toBe(person.id)
})

// Our own actions and pages ---------------------------------------------------------------------------

type Sent = { headers: Record<string, string>; data: Buffer }

/** Presses a button of the Team page and keeps what the browser would have sent. The server never gets it. */
async function catchRequest(page: Page, press: () => Promise<void>): Promise<Sent> {
  const caught = Promise.withResolvers<Sent>()
  await page.route('**/admin/team*', async (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    const { cookie: _, 'x-forwarded-for': __, ...headers } = await request.allHeaders()
    for (const name of Object.keys(headers)) if (/^:|^(host|content-length)$/.test(name)) delete headers[name]
    caught.resolve({ headers, data: request.postDataBuffer() ?? Buffer.alloc(0) })
    await route.abort()
  })
  await press()
  const sent = await caught.promise
  await page.unroute('**/admin/team*')
  return sent
}

const send = (from: Page, { headers, data }: Sent, path = '/admin/team') =>
  from.request.post(path, { headers, data, maxRedirects: 0 })

/** All that a visitor can tell two answers apart by. The time is another each time. */
async function whole(response: APIResponse) {
  const headers = Object.fromEntries(Object.entries(response.headers()).filter(([name]) => name !== 'date'))
  return { status: response.status(), headers, body: await response.text() }
}

for (const scripts of [true, false]) {
  test(`who is no admin changes nothing with the very request of a Team form, with scripts ${scripts ? 'on' : 'off'}`, async ({
    newVisitor,
  }) => {
    test.setTimeout(90_000)
    const [admin, other, customer, person] = await Promise.all([
      makeAdmin(),
      makeAdmin(),
      makePerson(),
      makePerson(),
    ])
    const atWork = await newVisitor({ javaScriptEnabled: scripts })
    await bringSession(atWork.context(), admin.session)
    const visitor = await newVisitor()
    await bringSession(visitor.context(), (await signIn(customer)).session)
    const stranger = await newVisitor()

    // Right codes of the admin that were never used, so the code is no reason to refuse.
    const [app, second] = admin.apps
    const change = async (begin: () => Promise<void>, form: string, button: string, by = app) => {
      await begin()
      await confirmChange(changeForm(atWork, form), await by.code(), button)
    }
    const presses: Record<string, () => Promise<void>> = {
      'remove an admin': () =>
        change(() => opener(rowOf(atWork, other), 'Remove').click(), 'Remove admin', 'Remove'),
      'reset an admin': () =>
        change(() => opener(rowOf(atWork, other), 'Reset code apps').click(), 'Reset code apps', 'Reset'),
      'remove a code app': () =>
        change(
          () => opener(appList(atWork).getByRole('listitem').first(), 'Remove').click(),
          'Remove code app',
          'Remove',
        ),
      'begin a code app': () =>
        change(
          () => field(changeForm(atWork, 'Add a code app'), 'Device name').fill('Thief'),
          'Add a code app',
          'Show QR code',
          second,
        ),
      'add an admin': async () => addAdmin(atWork, person.email, await second.code()),
    }

    const everybody = idList([admin.id, other.id, customer.id, person.id])
    const state = () =>
      sql(`select user_id::text, setup_done_at::text from public.admin_users where user_id in (${everybody})
        union all select factor_id::text, name from public.admin_apps where user_id in (${everybody})
        union all select id::text, status::text from auth.mfa_factors where user_id in (${everybody})
        union all select id::text, action from public.audit_log where record_id in (${everybody})
        order by 1, 2`)
    const before = await state()
    expect(before.length).toBeGreaterThan(0)

    let last: Sent | undefined
    for (const [what, press] of Object.entries(presses)) {
      await test.step(what, async () => {
        await atWork.goto('/admin/team')
        await expect(heading(atWork)).toHaveText('Team')
        const sent = await catchRequest(atWork, press)
        // An action of ours, and not the address alone.
        expect(sent.headers['next-action'] !== undefined).toBe(scripts)
        expect(sent.data.length).toBeGreaterThan(50)
        for (const [who, from, path] of [
          ['a customer', visitor, '/admin/team'],
          // Next.js takes an action at every page that knows it, and no page before it says who may ask.
          ['a customer', visitor, '/login'],
          ['a stranger', stranger, '/admin/team'],
          ['a stranger', stranger, '/login'],
        ] as const) {
          const answer = await whole(await send(from, sent, path))
          const said = JSON.stringify(answer)
          for (const { email, id } of [admin, other, person]) {
            expect(said, who).not.toContain(email)
            expect(said, who).not.toContain(id)
          }
          expect(setupCodeIn(said), who).toBeUndefined()
          for (const word of ['QR code', 'otpauth', 'data:image/svg', 'Code apps', 'faults', 'problem']) {
            expect(said, who).not.toContain(word)
          }
          if (who === 'a customer') {
            const missing = await whole(await send(from, sent, '/nowhere'))
            expect(missing.status).toBeGreaterThanOrEqual(400)
            // Where Next.js hands an action on to another page, it says 200 and puts "not found" into the body.
            if (path === '/login') expect(answer.body).toBe(missing.body)
            else expect(answer).toEqual(missing)
          } else if (path === '/admin/team') {
            expect(answer.headers.location ?? answer.headers['x-action-redirect']).toContain('/login')
          }
        }
        expect(await state()).toEqual(before)
        last = sent
      })
    }

    // The control: the last of them is right in itself, its code is still unused, and only the session was missing.
    if (!last) throw new Error('Nothing was sent')
    await send(atWork, last)
    const added = await sql(`select 1 from public.admin_users where user_id in (${idList([person.id])})`)
    expect(added).toEqual(['1'])
  })
}

test('for a customer every address below /admin is the page that does not exist, in every part', async ({
  page,
}) => {
  await bringSession(page.context(), (await signIn(await makePerson())).session)
  for (const [kind, headers] of [
    ['a page', {}],
    ['what a link fetches', { rsc: '1' }],
  ] as const) {
    const get = async (path: string) => whole(await page.request.get(path, { headers, maxRedirects: 0 }))
    const missing = await get('/nowhere')
    expect(missing).toEqual(await get('/nowhere/else'))
    expect(missing.status).toBe(404)
    expect(missing.body.length).toBeGreaterThan(500)
    for (const path of ['/admin', '/admin/team', '/admin/nowhere', '/%61dmin/team', '/admin/team?remove=x']) {
      const answer = await get(path)
      // Next.js says there that the address was rewritten, for all of /admin alike, and we cannot stop it. It tells
      // no more than a visitor who is signed out sees: that /admin leads to the sign-in page.
      if (kind === 'what a link fetches') {
        expect(answer.headers['x-nextjs-rewritten-path']).toBe('/page-not-found')
        delete answer.headers['x-nextjs-rewritten-path']
        // Only what was asked.
        delete answer.headers['x-nextjs-rewritten-query']
      }
      expect(answer, `${kind}: ${path}`).toEqual(missing)
    }
  }
})
