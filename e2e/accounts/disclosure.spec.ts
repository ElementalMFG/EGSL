import type { BrowserContext, Page } from '@playwright/test'
import { askForEmail, type Asks, ASKS, expectSent, giveCode } from './support/customer-pages.ts'
import { readForm } from './support/forms.ts'
import { mailCount } from './support/mail.ts'
import { expectAt, givePassword, main } from './support/pages.ts'
import { forgetEmails, makeAdmin, makePerson, newEmail } from './support/people.ts'
import { SITE_URL } from './support/stack.ts'
import { expect, newAddress, test } from './support/test.ts'

// 006 T034: no form tells whether an address has an account (FR-013, SC-003). The same text and the same page
// address here; the same time below.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })

const PAGES: Asks[] = ['/login', '/signup', '/reset-password']
const AFTER = { '/login': '/login/code', '/signup': '/signup', '/reset-password': '/reset-password' } as const
const CODE_BUTTON = { '/login': 'Sign In', '/reset-password': 'Continue' } as const
const WRONG = 'not the password of anybody'

// What is read ------------------------------------------------------------------------------------------

/** What a stranger can read off one screen, with the address they typed taken out. */
async function screen(page: Page, email: string) {
  // The answer is there: the button no longer says that it works.
  await expect(main(page).locator('form[aria-busy="true"]')).toHaveCount(0)
  // While one page takes the place of another, there is no title for a moment.
  await expect(page).toHaveTitle(/./)
  const cookies = await page.context().cookies()
  return {
    address: page.url().replace(SITE_URL, ''),
    title: await page.title(),
    text: (await page.locator('body').innerText()).replaceAll(email, '{address}'),
    fields: await main(page)
      .locator('input:not([type="hidden"])')
      .evaluateAll((inputs, typed) => {
        return inputs.map((input) => {
          const { name, value, ariaInvalid } = input as HTMLInputElement
          return [name, value === typed ? '{address}' : value, ariaInvalid]
        })
      }, email),
    cookies: cookies.map(({ name, value }) => [name, value.length]).sort(),
  }
}
/**
 * What comes only once scripts run has to be there before the screens are compared: the robot check, due from the third
 * request or the third wrong password on, and the hint of "Send again".
 */
async function expectComplete(page: Page, { check, hint = false }: { check: boolean; hint?: boolean }) {
  if (hint) await expect(main(page).getByText('You can send it again after a minute.')).toBeVisible()
  const token = main(page).locator('input[name="cf-turnstile-response"]')
  if (check) await expect(token).toHaveValue(/^pass\./)
  else await expect(token).toHaveCount(0)
}
type Screen = Awaited<ReturnType<typeof screen>>

/** Everybody a stranger can ask about. All addresses are equally long. */
async function everybody() {
  const [known, waiting, admin] = await Promise.all([
    makePerson(),
    makePerson({ confirmed: false }),
    makeAdmin(),
  ])
  return {
    nobody: newEmail(),
    'a customer': known.email,
    'an account that is not confirmed': waiting.email,
    'an admin': admin.email,
  }
}

/** Goes the same way for each of them, and expects the same screens as for an address that nobody has. */
async function expectSame(
  newVisitor: () => Promise<Page>,
  way: (page: Page, email: string, see: () => Promise<void>) => Promise<void>,
) {
  // Side by side: each is a visitor of their own, so the limits do not mix.
  const seen = await Promise.all(
    Object.entries(await everybody()).map(async ([who, email]): Promise<[who: string, screens: Screen[]]> => {
      const page = await newVisitor()
      const screens: Screen[] = []
      await way(page, email, async () => void screens.push(await screen(page, email)))
      return [who, screens]
    }),
  )
  const [[, nobody] = ['', []], ...others] = seen
  expect(nobody).not.toHaveLength(0)
  for (const [who, screens] of others) expect(screens, who).toEqual(nobody)
}

for (const scripts of [true, false]) {
  test.describe(`the same text and address, with scripts ${scripts ? 'on' : 'off'}`, () => {
    test.describe.configure({ timeout: 90_000 })

    test('for a password, also when it is paused', async ({ newVisitor }) => {
      await expectSame(
        () => newVisitor({ javaScriptEnabled: scripts }),
        async (page, email, see) => {
          await page.goto('/login?next=/contact')
          for (let tries = 1; tries <= 6; tries++) {
            const answered = page.waitForResponse((response) => response.request().method() === 'POST')
            await givePassword(page, { email, password: WRONG })
            await (await answered).finished()
            await expect(main(page)).toContainText(
              tries <= 5 ? 'Email or password is not right.' : 'Too many tries.',
            )
            if (scripts) await expectComplete(page, { check: tries >= 3 })
            await see()
          }
        },
      )
    })

    for (const path of PAGES) {
      test(`for an email asked for on ${path}, and a wrong code`, async ({ newVisitor }) => {
        await expectSame(
          () => newVisitor({ javaScriptEnabled: scripts }),
          async (page, email, see) => {
            // The third one is over the limit of an hour, which is not told either.
            for (let times = 1; times <= 3; times++) {
              await page.context().clearCookies()
              await page.goto(`${path}?next=/contact`)
              await askForEmail(page, email, path)
              await expectSent(page, email)
              if (scripts) await expectComplete(page, { check: times >= 3, hint: true })
              await see()
            }
            for (let tries = 1; tries <= 6; tries++) {
              const answered = page.waitForResponse((response) => response.request().method() === 'POST')
              if (path === '/signup') {
                await main(page).getByLabel('Name', { exact: true }).fill('Test Person')
                await main(page).getByLabel('Password', { exact: true }).fill('violet harbour teapot')
                await giveCode(page, '00000000', 'Create Account')
              } else {
                await giveCode(page, '00000000', CODE_BUTTON[path])
              }
              await (await answered).finished()
              await expect(main(page)).toContainText(
                tries <= 5 ? 'That code is not right or too old.' : 'Too many tries.',
              )
              await expect(page).toHaveURL((url) => url.pathname === AFTER[path])
              if (scripts) await expectComplete(page, { check: true, hint: true })
              await see()
            }
          },
        )
      })
    }
  })
}

test('an address without an account gets no email about a new password', async ({ page }) => {
  const [unknown, { email: known }] = [newEmail(), await makePerson()]
  for (const email of [unknown, known]) {
    await page.goto('/reset-password')
    await page.context().clearCookies()
    await page.goto('/reset-password')
    await askForEmail(page, email, '/reset-password')
    await expectSent(page, email)
  }
  // The later one is there, so the earlier one would be too.
  await expect.poll(() => mailCount(known, 'reset')).toBe(1)
  expect(await mailCount(unknown)).toBe(0)
  await expectAt(page, '/reset-password')
})

// How long it takes ---------------------------------------------------------------------------------------

const TRIES = 50
/**
 * SC-003 allows 100 milliseconds between the medians of 50 tries each. That alone would miss a real leak: when the
 * email was sent before the answer, they lay 77 to 101 apart, and 74 for a password without its waiting time. As it
 * should be they lay 0 to 15 apart, on a computer with more work than processors (2027-01-01). So the limit is
 * between the two.
 *
 * A busy machine does not break it, because the tries of both kinds take turns, so a slow moment meets both; the
 * order is A B B A, so each follows each equally often, as an email is still being sent when the next try begins;
 * only the answer of the server is timed, not the browser; and a median does not care about the worst 24 tries.
 */
const LIMIT_MS = 40

const median = (times: number[]) => {
  const sorted = times.toSorted((a, b) => a - b)
  const [low = 0, high = 0] = [sorted[sorted.length / 2 - 1], sorted[sorted.length / 2]]
  return (low + high) / 2
}

/** Sends a form as a browser without scripts does, with what the page put into it, and says how long it took. */
async function prepare(page: Page, button: string) {
  const sent = await readForm(page, button)
  return async (context: BrowserContext, typed: Record<string, string>) => {
    const multipart = { ...sent.fields, ...typed }
    for (const name of Object.keys(typed)) expect(Object.keys(sent.fields)).toContain(name)
    const start = performance.now()
    const response = await context.request.post(sent.action, {
      multipart,
      maxRedirects: 0,
      // Each try is another visitor, or the limits would answer.
      headers: { origin: SITE_URL, 'x-forwarded-for': newAddress() },
    })
    const body = await response.text()
    return { ms: performance.now() - start, status: response.status(), body }
  }
}

/** The medians for the two kinds of addresses. `send` answers how long one try took. */
async function expectSameTime(send: (known: boolean, index: number) => Promise<number>) {
  const times = { known: [] as number[], unknown: [] as number[] }
  const both = async (index: number, knownFirst: boolean) => {
    for (const known of [knownFirst, !knownFirst]) {
      times[known ? 'known' : 'unknown'].push(await send(known, index))
    }
  }
  // Not measured: the first answers of a fresh server are slow.
  await both(0, true)
  times.known.length = times.unknown.length = 0
  for (let index = 1; index <= TRIES; index++) await both(index, index % 2 === 0)

  const [known, unknown] = [median(times.known), median(times.unknown)]
  const words = `known ${known.toFixed(1)} ms, unknown ${unknown.toFixed(1)} ms`
  test.info().annotations.push({ type: 'medians', description: words })
  expect(Math.abs(known - unknown), words).toBeLessThan(LIMIT_MS)
}

/** One address for each try: the limits also count per address. */
async function addresses(count = TRIES + 1) {
  const known: string[] = []
  while (known.length < count) {
    const some = Array.from({ length: Math.min(10, count - known.length) }, () => makePerson())
    known.push(...(await Promise.all(some)).map(({ email }) => email))
  }
  return { known, unknown: Array.from({ length: count }, () => newEmail()) }
}

test.describe('the same time', () => {
  test.describe.configure({ timeout: 180_000 })
  test.use({ javaScriptEnabled: false })

  test('for a wrong password', async ({ page, context }) => {
    const people = await addresses()
    await page.goto('/login')
    const post = await prepare(page, 'Sign In')
    await expectSameTime(async (known, index) => {
      const email = people[known ? 'known' : 'unknown'][index] ?? ''
      const { ms, body } = await post(context, { email, password: WRONG })
      expect(body).toContain('Email or password is not right.')
      return ms
    })
  })

  for (const path of PAGES) {
    test(`for an email asked for on ${path}`, async ({ page, context }) => {
      const people = await addresses()
      await page.goto(path)
      const post = await prepare(page, ASKS[path])
      await expectSameTime(async (known, index) => {
        // Strangers may ask for 85 emails a day.
        if (index % 10 === 0) await forgetEmails()
        const email = people[known ? 'known' : 'unknown'][index] ?? ''
        const { ms, status } = await post(context, { email })
        expect(status).toBe(303)
        return ms
      })
      // An account for the last address may still be on its way, and is deleted with the others.
      const [last = ''] = people.unknown.slice(-1)
      if (path !== '/reset-password') await expect.poll(() => mailCount(last)).toBe(1)
    })

    test(`for a wrong code after ${path}`, async ({ newVisitor }) => {
      const ready = async (email: string) => {
        const page = await newVisitor({ javaScriptEnabled: false })
        await page.goto(path)
        await askForEmail(page, email, path)
        await expectSent(page, email)
        const button = path === '/signup' ? 'Create Account' : CODE_BUTTON[path]
        return { page, post: await prepare(page, button) }
      }
      // Two of each, because one address takes 50 wrong codes in an hour before it is paused.
      const people = await addresses(2)
      const visitors = {
        known: await Promise.all(people.known.map(ready)),
        unknown: await Promise.all(people.unknown.map(ready)),
      }
      const rest: Record<string, string> =
        path === '/signup' ? { name: 'Test Person', password: 'violet harbour teapot' } : {}
      await expectSameTime(async (known, index) => {
        const visitor = visitors[known ? 'known' : 'unknown'][index % 2]
        if (!visitor) throw new Error('There is no such visitor')
        const { ms, body } = await visitor.post(visitor.page.context(), { code: '00000000', ...rest })
        expect(body).toContain('That code is not right or too old.')
        return ms
      })
    })
  }
})
