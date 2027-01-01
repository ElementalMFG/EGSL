import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SAYS } from '@/lib/auth/form-state'

// 006 T026, T027, T029: what the forms of signing in and the Team page do with an answer. The functions behind
// them have tests of their own (service.test.ts), so they are replaced here.

vi.mock('@/lib/env/client', () => ({
  clientEnv: {
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  },
}))
const service = vi.hoisted(() => ({
  requestCode: vi.fn(),
  sendNewLink: vi.fn(),
  signInWithCode: vi.fn(),
  signInWithLink: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('@/lib/auth/service', () => service)
const steps = vi.hoisted(() => ({ askedAddress: vi.fn(), keepAddress: vi.fn(), forgetAddress: vi.fn() }))
vi.mock('@/lib/auth/asked-address', () => steps)
const { openedLink } = vi.hoisted(() => ({ openedLink: vi.fn() }))
vi.mock('@/lib/auth/email-link', () => ({ openedLink }))
/** The cookies that the browser sends. */
const brought = vi.hoisted(() => ({ cookies: [{ name: 'eg-browser', value: 'x' }] as object[] }))
const { setCookie } = vi.hoisted(() => ({ setCookie: vi.fn() }))
vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => brought.cookies, set: setCookie }),
}))
const apps = vi.hoisted(() => ({
  verifyAppCode: vi.fn(),
  giveSetupCode: vi.fn(),
  startApp: vi.fn(),
  confirmApp: vi.fn(),
  removeApp: vi.fn(),
}))
vi.mock('@/lib/auth/admin-apps', () => apps)
const access = vi.hoisted(() => ({ readAccess: vi.fn(), requireAdmin: vi.fn() }))
vi.mock('@/lib/auth/access', () => access)
const { addedApps } = vi.hoisted(() => ({ addedApps: vi.fn() }))
vi.mock('@/lib/auth/added-apps', () => ({ addedApps }))
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/cache', () => ({ refresh }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw new Error(`to ${to}`)
  },
}))

/** The tables and functions of the database, by name. */
const answers = vi.hoisted(() => new Map<string, { data: unknown; error: unknown }>())
const asked = vi.hoisted(() => [] as [string, unknown][])
vi.mock('@/lib/supabase/server', () => ({
  createServerSupabase: async () => {
    const answer = (name: string) => answers.get(name) ?? { data: null, error: null }
    return {
      rpc: async (name: string, given: unknown) => {
        asked.push([name, given])
        return answer(name)
      },
      from: (table: string) => {
        const query = {
          select: () => query,
          eq: (column: string, value: unknown) => {
            asked.push([`${table}.${column}`, value])
            return query
          },
          maybeSingle: async () => answer(table),
        }
        return query
      },
    }
  },
}))

const actions = await import('@/lib/auth/actions')

const ME = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'
const EMAIL = 'person@example.test'
const APP = { name: 'Work phone', qrCode: 'data:image/svg+xml;utf-8,<svg/>', secret: 'ABCD2345'.repeat(4) }

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}
const no = (reason: string) => ({ ok: false, reason })
const yes = (access: string) => ({ ok: true, access })

beforeEach(() => {
  vi.clearAllMocks()
  answers.clear()
  asked.length = 0
  brought.cookies = [{ name: 'eg-browser', value: 'x' }]
  access.requireAdmin.mockResolvedValue({ id: ME, sessionId: ME })
  access.readAccess.mockResolvedValue({ access: 'admin_password', person: { id: ME, email: EMAIL } })
  apps.verifyAppCode.mockResolvedValue(yes('admin'))
  apps.startApp.mockResolvedValue({ ok: true, qrCode: APP.qrCode, secret: APP.secret })
})

describe('signing in with a password', () => {
  const send = (fields: Record<string, string>) => actions.signIn({}, form(fields))

  it('says beside each field what is missing, and asks nobody', async () => {
    expect(await send({ email: 'not an address', password: '' })).toEqual({
      email: 'not an address',
      stay: false,
      faults: { email: SAYS.emailMissing, password: SAYS.passwordMissing },
    })
    expect(service.signInWithPassword).not.toHaveBeenCalled()
  })

  it.each([
    ['wrong', { faults: { password: 'Email or password is not right.' } }],
    ['paused', { faults: { password: 'Too many tries. Wait 15 minutes, or sign in with an email.' } }],
    [
      'paused_visitor',
      {
        faults: {
          password: 'Too many tries from this connection. Sign in with an email, or try again in an hour.',
        },
      },
    ],
    ['down', { problem: 'Signing in does not work just now. Please try again in a few minutes.' }],
  ])('says "%s" in words, and keeps what was typed but not the password', async (reason, said) => {
    service.signInWithPassword.mockResolvedValue(no(reason))
    expect(await send({ email: ` ${EMAIL} `, password: 'typed', stay: 'on' })).toEqual({
      email: ` ${EMAIL} `,
      stay: true,
      ...said,
    })
    expect(service.signInWithPassword).toHaveBeenCalledWith({
      email: EMAIL,
      password: 'typed',
      stay: true,
      checkedForRobots: false,
    })
  })

  it.each([
    ['customer', '/contact', '/contact'],
    ['customer', undefined, '/customer'],
    ['customer', 'https://elsewhere.invalid/', '/customer'],
    ['admin_code', '/admin/team', '/login/admin?next=%2Fadmin%2Fteam'],
    ['admin_apps', undefined, '/login/admin'],
    ['admin_password', '//elsewhere.invalid', '/login/admin'],
    ['admin', undefined, '/admin'],
    ['admin', '/login', '/admin'],
    ['admin', '/customer', '/customer'],
  ])('leads %s with next=%s to %s', async (stage, next, to) => {
    service.signInWithPassword.mockResolvedValue(yes(stage))
    await expect(send({ email: EMAIL, password: 'typed', ...(next ? { next } : {}) })).rejects.toThrow(
      new Error(`to ${to}`),
    )
  })
})

describe('a browser that brings no cookie', () => {
  beforeEach(() => {
    brought.cookies = []
  })

  // Nobody can tell a first visit from a browser that blocks them, before one was sent and came back or not.
  it.each([
    [{}, '/auth/cookies?next='],
    [{ next: '/contact' }, '/auth/cookies?next=%2Fcontact'],
  ])('is looked at after the right password, with %o', async (fields, to) => {
    service.signInWithPassword.mockResolvedValue(yes('customer'))
    await expect(actions.signIn({}, form({ email: EMAIL, password: 'typed', ...fields }))).rejects.toThrow(
      new Error(`to ${to}`),
    )
  })

  it('and on the way to the code', async () => {
    service.requestCode.mockResolvedValue({ ok: true })
    await expect(actions.signIn({}, form({ email: EMAIL, way: 'email' }))).rejects.toThrow(
      new Error('to /auth/cookies?step=code'),
    )
  })
})

describe('asking for an email', () => {
  const send = (fields: Record<string, string>) => actions.signIn({}, form({ way: 'email', ...fields }))

  it('needs the address only, and leads to the code with what the next step has to know', async () => {
    service.requestCode.mockResolvedValue({ ok: true })
    await expect(
      send({ email: ` ${EMAIL} `, password: 'typed', stay: 'on', next: '/contact' }),
    ).rejects.toThrow(new Error('to /login/code'))
    expect(service.requestCode).toHaveBeenCalledWith('sign_in', {
      email: EMAIL,
      next: '/contact',
      checkedForRobots: false,
    })
    expect(steps.keepAddress).toHaveBeenCalledWith('sign_in', { email: EMAIL, next: '/contact', stay: true })
    expect(service.signInWithPassword).not.toHaveBeenCalled()
  })

  it.each([
    ['https://elsewhere.invalid/', null],
    ['/login', null],
    ['/customer', '/customer'],
  ])('keeps next=%s as %s', async (next, kept) => {
    service.requestCode.mockResolvedValue({ ok: true })
    await expect(send({ email: EMAIL, next })).rejects.toThrow(new Error('to /login/code'))
    expect(steps.keepAddress).toHaveBeenCalledWith('sign_in', { email: EMAIL, next: kept, stay: false })
  })

  it('refuses a wrong address beside its field, and asks nobody', async () => {
    expect(await send({ email: 'not an address', password: '' })).toEqual({
      email: 'not an address',
      stay: false,
      faults: { email: SAYS.emailMissing },
    })
    expect(service.requestCode).not.toHaveBeenCalled()
  })

  it.each([
    ['used_up', 'We cannot send email just now. Please use another way to sign in.'],
    ['down', 'Signing in does not work just now. Please try again in a few minutes.'],
  ])('says "%s" in words and keeps the address', async (reason, problem) => {
    service.requestCode.mockResolvedValue(no(reason))
    expect(await send({ email: EMAIL })).toEqual({ email: EMAIL, stay: false, problem })
    expect(steps.keepAddress).not.toHaveBeenCalled()
  })
})

describe('the code from an email', () => {
  const ASKED = { email: EMAIL, next: '/contact', stay: false, at: 1 }
  beforeEach(() => steps.askedAddress.mockResolvedValue(ASKED))

  it('signs in the address that was asked for, whatever the form says, and returns', async () => {
    service.signInWithCode.mockResolvedValue({ ...yes('customer'), hadAccount: true })
    const given = form({ code: '1234 5678', stay: 'on', email: 'other@example.test', next: '/' })
    await expect(actions.giveEmailCode({}, given)).rejects.toThrow(new Error('to /contact'))
    expect(service.signInWithCode).toHaveBeenCalledWith({ email: EMAIL, code: '1234 5678', stay: true })
    expect(steps.forgetAddress).toHaveBeenCalled()
  })

  it.each([
    ['wrong', { faults: { code: 'That code is not right or too old.' } }],
    ['paused', { faults: { code: 'Too many tries. Wait 15 minutes, then try again.' } }],
    ['down', { problem: SAYS.down }],
  ])('says "%s" in words and keeps the address and the choice', async (reason, said) => {
    service.signInWithCode.mockResolvedValue(no(reason))
    expect(await actions.giveEmailCode({}, form({ code: '1', stay: 'on' }))).toEqual({ stay: true, ...said })
    expect(steps.forgetAddress).not.toHaveBeenCalled()
  })

  it('counts no try for an empty field, and begins again without an address', async () => {
    expect(await actions.giveEmailCode({}, form({ code: ' ' }))).toEqual({
      stay: false,
      faults: { code: SAYS.emailCodeMissing },
    })
    steps.askedAddress.mockResolvedValue(null)
    await expect(actions.giveEmailCode({}, form({ code: '1' }))).rejects.toThrow(new Error('to /login'))
    await expect(actions.sendCodeAgain()).rejects.toThrow(new Error('to /login'))
    expect(service.signInWithCode).not.toHaveBeenCalled()
    expect(service.requestCode).not.toHaveBeenCalled()
  })

  it('is sent again to the same address, and the wait begins anew', async () => {
    service.requestCode.mockResolvedValue({ ok: true })
    expect(await actions.sendCodeAgain()).toEqual({ sent: true })
    expect(service.requestCode).toHaveBeenCalledWith('sign_in', {
      email: EMAIL,
      next: '/contact',
      checkedForRobots: false,
    })
    expect(steps.keepAddress).toHaveBeenCalledWith('sign_in', { email: EMAIL, next: '/contact', stay: false })
    service.requestCode.mockResolvedValue(no('used_up'))
    expect(await actions.sendCodeAgain()).toEqual({ problem: SAYS.usedUp })
  })
})

describe('the link from an email', () => {
  beforeEach(() => openedLink.mockResolvedValue({ kind: 'sign_in', next: '/contact', canSendAgain: true }))

  it.each([
    ['sign_in', 'customer', '/contact'],
    ['sign_up', 'customer', '/contact'],
    ['sign_in', 'admin_password', '/login/admin?next=%2Fcontact'],
    ['reset', 'customer', '/reset-password?next=%2Fcontact'],
  ])('of kind %s leads %s to %s', async (kind, stage, to) => {
    openedLink.mockResolvedValue({ kind, next: '/contact', canSendAgain: true })
    service.signInWithLink.mockResolvedValue(yes(stage))
    await expect(actions.confirmLink({}, form({ stay: 'on', link: 'shown' }))).rejects.toThrow(
      new Error(`to ${to}`),
    )
    expect(service.signInWithLink).toHaveBeenCalledWith({ stay: true, link: 'shown' })
    // The next person at this computer must not read it.
    expect(steps.forgetAddress).toHaveBeenCalled()
    // So that the next page says whose account it is.
    expect(setCookie).toHaveBeenCalledWith(
      'eg-by-link',
      '1',
      expect.objectContaining({ httpOnly: true, maxAge: 60 }),
    )
  })

  it.each([
    ['old_link', { old: true }],
    ['other_link', { problem: SAYS.otherLink }],
    ['paused', { problem: 'Too many tries. Wait 15 minutes, then try again.' }],
    ['down', { problem: SAYS.down }],
  ])('says what "%s" means', async (reason, said) => {
    service.signInWithLink.mockResolvedValue(no(reason))
    expect(await actions.confirmLink({}, form({}))).toEqual({ stay: false, ...said })
  })

  it('sends a new one and goes on to its code', async () => {
    service.sendNewLink.mockResolvedValue({ ok: true, kind: 'sign_up', email: EMAIL, next: '/contact' })
    await expect(actions.sendLinkAgain({}, form({ link: 'shown' }))).rejects.toThrow(
      new Error('to /login/code'),
    )
    expect(service.sendNewLink).toHaveBeenCalledWith({ checkedForRobots: false, link: 'shown' })
    expect(steps.keepAddress).toHaveBeenCalledWith('sign_in', { email: EMAIL, next: '/contact', stay: false })
  })

  it('or leads to the sign-in page when it does not know for whom, or to a new reset', async () => {
    service.sendNewLink.mockResolvedValue(no('start_again'))
    await expect(actions.sendLinkAgain({}, form({ link: 'shown' }))).rejects.toThrow(new Error('to /login'))
    service.sendNewLink.mockResolvedValue(no('other_link'))
    expect(await actions.sendLinkAgain({}, form({}))).toEqual({
      problem: 'Another link was opened in this browser. Open the link from your email again.',
    })
    service.sendNewLink.mockResolvedValue(no('used_up'))
    expect(await actions.sendLinkAgain({}, form({ link: 'shown' }))).toEqual({ problem: SAYS.usedUp })
    service.sendNewLink.mockResolvedValue({ ok: true, kind: 'reset', email: EMAIL, next: '/customer' })
    await expect(actions.sendLinkAgain({}, form({ link: 'shown' }))).rejects.toThrow(
      new Error('to /reset-password'),
    )
    expect(steps.keepAddress).toHaveBeenCalledWith('reset', { email: EMAIL, next: '/customer', stay: false })
  })
})

describe('the steps of an admin', () => {
  it('takes the address from the session, never from the form', async () => {
    service.signInWithPassword.mockResolvedValue(no('wrong'))
    await actions.giveAdminPassword({}, form({ password: 'typed', email: 'other@example.test' }))
    expect(service.signInWithPassword).toHaveBeenCalledWith({
      email: EMAIL,
      password: 'typed',
      stay: false,
      checkedForRobots: false,
    })
  })

  it.each([
    ['wrong', SAYS.wrongCode],
    ['used', SAYS.usedCode],
    ['paused', 'Too many tries. Wait 15 minutes, then try again.'],
  ])('says "%s" beside the app code', async (reason, said) => {
    apps.verifyAppCode.mockResolvedValue(no(reason))
    expect(await actions.giveAppCode({}, form({ code: '123 456' }))).toEqual({ faults: { code: said } })
    expect(apps.verifyAppCode).toHaveBeenCalledWith({ code: '123 456', purpose: 'sign_in' })
  })

  it.each([
    ['signed_out', '/login?next=%2Fadmin%2Fteam'],
    ['password_first', '/login/admin?next=%2Fadmin%2Fteam'],
    ['not_allowed', '/login/admin?next=%2Fadmin%2Fteam'],
  ])('begins again after "%s", with the way back', async (reason, to) => {
    for (const [action, call] of [
      [actions.giveAppCode, apps.verifyAppCode],
      [actions.giveSetupCode, apps.giveSetupCode],
    ] as const) {
      call.mockResolvedValue(no(reason))
      await expect(action({}, form({ code: 'x', next: '/admin/team' }))).rejects.toThrow(
        new Error(`to ${to}`),
      )
    }
  })

  it('asks for a code that is missing without counting a try', async () => {
    expect(await actions.giveAppCode({}, form({}))).toEqual({ faults: { code: SAYS.appCodeMissing } })
    expect(await actions.giveSetupCode({}, form({ code: ' ' }))).toEqual({
      faults: { code: SAYS.setupCodeMissing },
    })
    expect(apps.verifyAppCode).not.toHaveBeenCalled()
    expect(apps.giveSetupCode).not.toHaveBeenCalled()
  })
})

describe('adding an app in the set-up', () => {
  const confirm = (fields: Record<string, string>) =>
    actions.addSetupApp({ app: APP }, form({ step: 'confirm', ...fields }))

  it('needs a name, and then shows the picture and the key', async () => {
    expect(await actions.addSetupApp({}, form({ name: ' ' }))).toMatchObject({
      faults: { name: SAYS.nameMissing },
    })
    expect(apps.startApp).not.toHaveBeenCalled()
    expect(await actions.addSetupApp({}, form({ name: APP.name }))).toEqual({ name: APP.name, app: APP })
  })

  it('takes the second app only with the box, and then the code is not used up', async () => {
    addedApps.mockResolvedValue(1)
    expect(await confirm({ code: '123456' })).toEqual({
      app: APP,
      twoDevices: false,
      faults: { twoDevices: SAYS.twoDevicesMissing },
    })
    expect(apps.confirmApp).not.toHaveBeenCalled()
    apps.confirmApp.mockResolvedValue(yes('admin'))
    await expect(confirm({ code: '123456', twoDevices: 'on' })).rejects.toThrow(new Error('to /admin'))
  })

  it('does not believe a form that calls the second app the first', async () => {
    addedApps.mockResolvedValue(1)
    await confirm({ code: '123456', second: 'no' })
    expect(apps.confirmApp).not.toHaveBeenCalled()
  })

  it('keeps the picture after a wrong code, and goes on to the second app', async () => {
    addedApps.mockResolvedValue(0)
    apps.confirmApp.mockResolvedValue(no('wrong'))
    expect(await confirm({ code: '1' })).toEqual({
      app: APP,
      twoDevices: false,
      faults: { code: SAYS.wrongCode },
    })
    apps.confirmApp.mockResolvedValue(yes('admin_apps'))
    await expect(confirm({ code: '1', next: '/admin/team' })).rejects.toThrow(
      new Error('to /login/admin?next=%2Fadmin%2Fteam'),
    )
  })

  it('begins again when the app is too old, and never shows a picture from elsewhere', async () => {
    addedApps.mockResolvedValue(0)
    apps.confirmApp.mockResolvedValue(no('start_again'))
    expect(await confirm({ code: '1' })).toEqual({ name: APP.name, faults: { name: SAYS.startAgain } })

    const planted = { ...APP, qrCode: 'https://elsewhere.invalid/x.png' }
    const state = await actions.addSetupApp({ app: planted }, form({ step: 'confirm', code: '1' }))
    expect(state.app).toBeUndefined()
  })
})

describe('an old tab of the set-up, after it was finished in another one', () => {
  it.each<Record<string, string>>([{}, { next: '/admin/team' }])(
    'leads on into the admin area, with %o',
    async (fields) => {
      access.readAccess.mockResolvedValue({ access: 'admin', person: { id: ME, email: EMAIL } })
      apps.confirmApp.mockResolvedValue(no('fresh_code_needed'))
      const to = new Error(`to ${fields.next ?? '/admin'}`)
      await expect(actions.addSetupApp({}, form({ name: APP.name, ...fields }))).rejects.toThrow(to)
      const code = form({ step: 'confirm', code: '123456', twoDevices: 'on', ...fields })
      await expect(actions.addSetupApp({ app: APP }, code)).rejects.toThrow(to)
      // No app is begun that nobody finishes, and no try is counted.
      expect(apps.startApp).not.toHaveBeenCalled()
      expect(apps.confirmApp).not.toHaveBeenCalled()
    },
  )
})

describe('the Team page', () => {
  it('asks who is calling before anything else', async () => {
    access.requireAdmin.mockRejectedValue(new Error('to /login'))
    for (const action of [actions.addAdmin, actions.changeAdmin, actions.addOwnApp, actions.removeOwnApp]) {
      await expect(action({}, form({ appCode: '123456' }))).rejects.toThrow('to /login')
    }
    expect(apps.verifyAppCode).not.toHaveBeenCalled()
    expect(asked).toEqual([])
  })

  describe('adds an admin', () => {
    const send = () => actions.addAdmin({}, form({ email: EMAIL.toUpperCase(), appCode: '123456' }))

    it('and returns the set-up code once', async () => {
      answers.set('customers', { data: { id: OTHER }, error: null })
      answers.set('grant_admin', { data: [{ user_id: OTHER, setup_code: 'ACDEFGHJKMNP' }], error: null })
      expect(await send()).toEqual({
        done: { what: 'added', id: OTHER, email: EMAIL, setupCode: 'ACDEFGHJKMNP' },
      })
      expect(asked).toContainEqual(['grant_admin', { user_email: EMAIL }])
      expect(refresh).toHaveBeenCalled()
    })

    it('but uses up no code for an address without a confirmed account, or an admin', async () => {
      expect(await send()).toEqual({
        email: EMAIL.toUpperCase(),
        faults: { email: 'There is no confirmed account with this address.' },
      })
      answers.set('customers', { data: { id: OTHER }, error: null })
      answers.set('admin_users', { data: { setup_done_at: '2027-01-01' }, error: null })
      expect(await send()).toMatchObject({ faults: { email: SAYS.isAdmin } })
      expect(apps.verifyAppCode).not.toHaveBeenCalled()
    })

    it('but not with a wrong code, and keeps the address', async () => {
      answers.set('customers', { data: { id: OTHER }, error: null })
      apps.verifyAppCode.mockResolvedValue(no('wrong'))
      expect(await send()).toEqual({
        email: EMAIL.toUpperCase(),
        faults: { appCode: SAYS.wrongCode },
      })
      expect(asked.map(([name]) => name)).not.toContain('grant_admin')
    })

    it.each([
      ['P0001', 'no auth user with that email', { faults: { email: SAYS.noAccount } }],
      ['P0001', 'that email address is not confirmed', { faults: { email: SAYS.noAccount } }],
      [
        'P0001',
        'more than one auth user with that email',
        { faults: { email: 'More than one account has this address, so nobody was added.' } },
      ],
      ['P0001', 'secret detail', { problem: SAYS.changeFailed }],
      ['42501', 'secret detail', { faults: { appCode: SAYS.freshCode } }],
      ['XX000', 'secret detail', { problem: SAYS.changeFailed }],
    ])('and says what %s "%s" means after an accepted code', async (code, message, said) => {
      answers.set('customers', { data: { id: OTHER }, error: null })
      answers.set('grant_admin', { data: null, error: { code, message } })
      expect(await send()).toEqual({ email: EMAIL.toUpperCase(), ...said })
      expect(apps.verifyAppCode).toHaveBeenCalledWith({ code: '123456', purpose: 'change' })
      // The list on the page may be old.
      expect(refresh).toHaveBeenCalled()
    })

    it.each([[[]], [[{ user_id: OTHER, setup_code: null }]]])(
      'and says so when they have finished meanwhile, so that there is no set-up code: %j',
      async (data) => {
        answers.set('customers', { data: { id: OTHER }, error: null })
        answers.set('grant_admin', { data, error: null })
        expect(await send()).toEqual({ email: EMAIL.toUpperCase(), faults: { email: SAYS.isAdmin } })
      },
    )

    it('and changes nothing while app codes cannot be checked', async () => {
      answers.set('customers', { data: { id: OTHER }, error: null })
      apps.verifyAppCode.mockResolvedValue(no('down'))
      expect(await send()).toEqual({ email: EMAIL.toUpperCase(), problem: SAYS.changeFailed })
      expect(asked.map(([name]) => name)).not.toContain('grant_admin')
    })

    it('and says so when the database does not answer', async () => {
      answers.set('customers', { data: null, error: { code: '' } })
      expect(await send()).toEqual({ email: EMAIL.toUpperCase(), problem: SAYS.changeFailed })
    })
  })

  describe('changes an admin', () => {
    const send = (what: string, user = OTHER) =>
      actions.changeAdmin({}, form({ what, user, appCode: '123456' }))
    beforeEach(() => answers.set('customers', { data: { email: EMAIL }, error: null }))

    it('removes one', async () => {
      expect(await send('remove')).toEqual({ done: { what: 'removed', id: OTHER, email: EMAIL } })
      expect(asked).toContainEqual(['revoke_admin', { p_user: OTHER }])
    })

    it('resets the apps of one', async () => {
      answers.set('reset_admin_apps', { data: 'ACDEFGHJKMNP', error: null })
      expect(await send('reset')).toEqual({
        done: { what: 'reset', id: OTHER, email: EMAIL, setupCode: 'ACDEFGHJKMNP' },
      })
    })

    it('signs out who removes themself', async () => {
      await expect(send('remove', ME)).rejects.toThrow(new Error('to /login'))
      expect(service.signOut).toHaveBeenCalledWith('this')
    })

    it.each([
      ['55000', { problem: 'The last admin cannot be removed.' }],
      ['P0002', { problem: SAYS.noAdminAnyMore }],
      ['42501', { faults: { appCode: SAYS.freshCode } }],
      ['XX000', { problem: SAYS.changeFailed }],
    ])('says what %s means', async (code, said) => {
      answers.set('revoke_admin', { data: null, error: { code, message: 'secret detail' } })
      expect(await send('remove')).toEqual(said)
    })

    it('does nothing that is not on its list', async () => {
      expect(await send('promote')).toEqual({ problem: SAYS.changeFailed })
      expect(await send('remove', 'nobody')).toEqual({ problem: SAYS.changeFailed })
      expect(apps.verifyAppCode).not.toHaveBeenCalled()
    })
  })

  describe('own apps', () => {
    it('needs a name before the code is used up', async () => {
      expect(await actions.addOwnApp({}, form({ appCode: '123456', name: '' }))).toEqual({
        name: '',
        faults: { name: SAYS.nameMissing },
      })
      expect(apps.verifyAppCode).not.toHaveBeenCalled()
      expect(await actions.addOwnApp({}, form({ appCode: '123456', name: APP.name }))).toEqual({
        name: APP.name,
        app: APP,
      })
    })

    it('adds the new one, or starts again after two minutes', async () => {
      const confirm = () => actions.addOwnApp({ app: APP }, form({ step: 'confirm', code: '654321' }))
      apps.confirmApp.mockResolvedValue(no('fresh_code_needed'))
      expect(await confirm()).toEqual({ name: APP.name, faults: { appCode: SAYS.tooSlow } })
      apps.confirmApp.mockResolvedValue(yes('admin'))
      expect(await confirm()).toEqual({ added: APP.name })
      expect(refresh).toHaveBeenCalled()
    })

    it('removes one with a code, which removeApp() checks itself', async () => {
      const send = () => actions.removeOwnApp({}, form({ app: OTHER, appCode: '123456' }))
      apps.removeApp.mockResolvedValue(no('used'))
      expect(await send()).toEqual({ faults: { appCode: SAYS.usedCode } })
      apps.removeApp.mockResolvedValue(no('last_app'))
      expect(await send()).toEqual({ problem: SAYS.oneApp })
      apps.removeApp.mockResolvedValue({ ok: true, signedOut: false })
      expect(await send()).toEqual({ removed: true })
      apps.removeApp.mockResolvedValue({ ok: true, signedOut: true })
      await expect(send()).rejects.toThrow(new Error('to /login?next=%2Fadmin%2Fteam'))
      expect(apps.verifyAppCode).not.toHaveBeenCalled()
      expect(apps.removeApp).toHaveBeenCalledWith({ factorId: OTHER, appCode: '123456' })
    })
  })
})
