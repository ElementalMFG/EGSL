import type { BrowserContext, Page } from '@playwright/test'
import { askForEmail, ASKS, expectSent, giveCode, isSignedIn, pressLink } from './support/customer-pages.ts'
import { readForm } from './support/forms.ts'
import { codeIn, lastMail, linkIn } from './support/mail.ts'
import { expectAt, field, givePassword, main, press, signInAsAdmin } from './support/pages.ts'
import { forgetEmails, makeAdmin, makePerson, newEmail, type Person } from './support/people.ts'
import { nextAtMicrosoft } from './support/provider.ts'
import { SITE_URL } from './support/stack.ts'
import { expect, newAddress, test } from './support/test.ts'

// 006 T046: how many steps signing in takes (SC-001), and how long its answers take.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })

// Steps ---------------------------------------------------------------------------------------------------

/** Counts what this browser sends to our site: each press of a form is one POST. */
function countPresses(context: BrowserContext) {
  let presses = 0
  context.on('request', (request) => {
    if (request.method() === 'POST' && request.url().startsWith(SITE_URL)) presses++
  })
  return () => presses
}

/** The numbers of SC-001. A way goes from our sign-in page to the account. */
const WAYS: Record<string, { presses: number; go: (page: Page, person: Person) => Promise<void> }> = {
  'a password': { presses: 1, go: givePassword },
  'a provider': {
    presses: 1,
    go: async (page, { email }) => {
      await nextAtMicrosoft({ email, edov: true })
      await press(main(page), 'Continue with Microsoft')
    },
  },
  'a code by email': {
    presses: 2,
    go: async (page, { email }) => {
      await askForEmail(page, email)
      await expectSent(page, email)
      await giveCode(page, codeIn(await lastMail(email, 'sign_in')))
    },
  },
  // The third step is opening the link.
  'the link of the email': {
    presses: 2,
    go: async (page, { email }) => {
      await askForEmail(page, email)
      await expectSent(page, email)
      await pressLink(page, linkIn(await lastMail(email, 'sign_in')))
    },
  },
}
for (const [way, { presses, go }] of Object.entries(WAYS)) {
  test(`SC-001: signing in with ${way} takes ${presses} presses on our pages`, async ({ page, context }) => {
    const person = await makePerson()
    await page.goto('/login')
    const count = countPresses(context)
    await go(page, person)
    await expectAt(page, '/customer')
    expect(await isSignedIn(context)).toBe(true)
    expect(count()).toBe(presses)
  })
}

test('SC-001: registering takes 2 presses', async ({ page, context }) => {
  const email = newEmail()
  await page.goto('/signup')
  const count = countPresses(context)
  await askForEmail(page, email, '/signup')
  await expectSent(page, email)
  await field(main(page), 'Name').fill('Test Person')
  await field(main(page), 'Password').fill('violet harbour teapot')
  await giveCode(page, codeIn(await lastMail(email, 'sign_up')), 'Create Account')
  await expectAt(page, '/customer')
  expect(count()).toBe(2)
})

test('SC-001: an admin takes 2 presses, password and code', async ({ page, context }) => {
  const admin = await makeAdmin()
  const count = countPresses(context)
  await signInAsAdmin(page, admin, admin.apps[0])
  expect(count()).toBe(2)
})

// Times ---------------------------------------------------------------------------------------------------

const LIMIT_MS = 1000
const PEOPLE = 20
/**
 * The 95th percentile of 20 tries is the second slowest. It holds the waiting time of research R7 and the page that
 * comes after the press. A slow page is slow in every round, a busy computer only now and then: so a step that is over
 * the limit is measured again, and fails when all three rounds are over it. Only the server is timed, not the browser,
 * and one try follows the other, so the tries do not slow each other down.
 */
const ROUNDS = 3

const percentile = (sorted: number[], part: number) => sorted[Math.ceil(sorted.length * part) - 1] ?? NaN
const spread = (times: number[]) => {
  const sorted = times.toSorted((a, b) => a - b)
  const [low, middle, high, most] = [0.05, 0.5, 0.95, 1].map((part) => percentile(sorted, part).toFixed(0))
  return `fastest ${low}, middle ${middle}, 95% ${high}, slowest ${most} ms`
}

test('the answers of signing in and out take less than a second, 95 of 100 times', async ({
  newVisitor,
  playwright,
}) => {
  test.setTimeout(300_000)
  // The forms, as the pages give them to a browser without scripts. They are the same for everybody.
  const page = await newVisitor({ javaScriptEnabled: false })
  const first = await makePerson()
  await page.goto('/login')
  const [password, ask] = [await readForm(page, 'Sign In'), await readForm(page, ASKS['/login'])]
  await askForEmail(page, first.email)
  await expectSent(page, first.email)
  const code = await readForm(page, 'Sign In')
  await giveCode(page, codeIn(await lastMail(first.email, 'sign_in')))
  await expectAt(page, '/customer')
  const out = await readForm(page, 'Sign out')

  /** One person, with an address of their own, goes through all four steps. */
  async function measure(person: Person) {
    const visitor = await playwright.request.newContext({
      extraHTTPHeaders: { origin: SITE_URL, 'x-forwarded-for': newAddress() },
    })
    const send = async (form: typeof ask, typed: Record<string, string>, leadsTo: string) => {
      const start = performance.now()
      const answer = await visitor.post(form.action, { multipart: { ...form.fields, ...typed } })
      await answer.body()
      const ms = performance.now() - start
      // A refusal can be fast.
      expect(new URL(answer.url()).pathname).toBe(leadsTo)
      return ms
    }
    const { email } = person
    try {
      const asking = await send(ask, { email }, '/login/code')
      const given = { code: codeIn(await lastMail(email, 'sign_in')) }
      return {
        'asking for an email': asking,
        'giving the code': await send(code, given, '/customer'),
        'signing out': await send(out, {}, '/login'),
        'signing in with a password': await send(password, { email, password: person.password }, '/customer'),
      }
    } finally {
      await visitor.dispose()
    }
  }

  // Not measured: the first answers of a fresh server are slow.
  await measure(await makePerson())
  const rounds: Record<string, string[]> = {}
  let slow: string[] = []
  for (let round = 1; round <= ROUNDS && (round === 1 || slow.length > 0); round++) {
    const times: Record<string, number[]> = {}
    for (let count = 0; count < PEOPLE; count++) {
      for (const [step, ms] of Object.entries(await measure(await makePerson())))
        (times[step] ??= []).push(ms)
    }
    // Strangers may ask for 85 emails a day.
    await forgetEmails()
    for (const [step, some] of Object.entries(times)) (rounds[step] ??= []).push(spread(some))
    const over = Object.entries(times)
      .filter(
        ([, some]) =>
          percentile(
            some.toSorted((a, b) => a - b),
            0.95,
          ) >= LIMIT_MS,
      )
      .map(([step]) => step)
    slow = round === 1 ? over : slow.filter((step) => over.includes(step))
  }
  const words = Object.entries(rounds).map(([step, all]) => `${step}: ${all.join(' | ')}`)
  test.info().annotations.push({ type: 'times', description: words.join('\n') })
  expect(slow, words.join('\n')).toEqual([])
})
