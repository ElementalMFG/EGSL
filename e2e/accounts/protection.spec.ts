import type { Page } from '@playwright/test'
import { bringSession, forgetSession } from './support/browser.ts'
import {
  addressField,
  askForEmail,
  type Asks,
  ASKS,
  expectSent,
  giveCode,
  HELP,
  isSignedIn,
  TELLS,
  whileDown,
} from './support/customer-pages.ts'
import { idList, sql } from './support/database.ts'
import { codeIn, lastMail, type Mail, mailCount, runJobs } from './support/mail.ts'
import {
  expectAccessible,
  expectAt,
  expectFault,
  field,
  givePassword,
  heading,
  main,
  press,
  SAYS,
} from './support/pages.ts'
import { asServer, makePerson, newEmail, type Person, signIn } from './support/people.ts'
import { answerRobotCheck, robotCheck, type Robots } from './support/robots.ts'
import { SITE_URL } from './support/stack.ts'
import { expect, newAddress, test } from './support/test.ts'

// 006 T037: attempts to break in are slowed and seen (User Story 6, scenarios 1 to 3 and 5; FR-017, FR-028, SC-004,
// research R8, R14). Scenario 4, the last 20 sign-ins, is in account.spec.ts.

test.use({ contextOptions: { reducedMotion: 'reduce' }, actionTimeout: 10_000 })
test.describe.configure({ timeout: 90_000 })

const WRONG = 'not the password'
const tryPassword = async (page: Page, email: string, password = WRONG) => {
  await page.goto('/login')
  await givePassword(page, { email, password })
}
/** One answer to a wrong password has to be there before the next try. */
const expectWrong = (page: Page) => expectFault(field(main(page), 'Password'), SAYS.wrongPassword)
const pausedText = 'Too many tries. Wait 15 minutes, or sign in with an email.'
/** After ten wrong ones over all addresses: this pause is an hour long. */
const pausedVisitorText =
  'Too many tries from this connection. Sign in with an email, or try again in an hour.'

/** What our gate said to the newest request for an email by this visitor: `refused` means that nothing is sent. */
const lastRequest = async (address: string) =>
  (
    await sql(`select result from public.sign_in_events
      where kind = 'email_request' and ip = '${address}' order by id desc limit 1`)
  )[0]
const requestCount = async (address: string) =>
  Number(
    (
      await sql(
        `select count(*) from public.sign_in_events where kind = 'email_request' and ip = '${address}'`,
      )
    )[0],
  )
/** Earlier requests of a visitor, each for an address of its own. */
const askedBefore = (address: string, count: number, ago = '10 minutes') =>
  sql(`insert into public.sign_in_events (at, kind, result, address_hash, ip, email_kind)
    select now() - interval '${ago}', 'email_request', 'ok', sha256(('${address}' || n)::bytea), '${address}', 'sign_in'
      from generate_series(1, ${count}) n`)

// Scenario 1 and SC-004 ------------------------------------------------------------------------------------

test('scenario 1: five wrong passwords pause the password for this visitor, whether or not there is an account', async ({
  newVisitor,
}) => {
  const person = await makePerson()
  for (const email of [person.email, newEmail()]) {
    const thief = await newVisitor()
    await thief.goto('/login')
    for (let tries = 1; tries <= 5; tries++) {
      await givePassword(thief, { email, password: WRONG })
      await expectWrong(thief)
    }
    // The right one as well.
    await givePassword(thief, { email, password: person.password })
    await expectFault(field(main(thief), 'Password'), pausedText)
    await expect(field(main(thief), 'Email')).toHaveValue(email)
    expect(await isSignedIn(thief.context())).toBe(false)
    // The other ways stay open.
    await askForEmail(thief, email)
    await expectSent(thief, email)
    await giveCode(thief, codeIn(await lastMail(email, 'sign_in')))
    await expectAt(thief, '/customer')
    expect(await isSignedIn(thief.context())).toBe(true)
  }
})

test('scenario 1: another visitor and a browser with the mark are not paused, and one email a day tells the owner', async ({
  page,
  address,
  newVisitor,
}) => {
  const person = await makePerson()
  await tryPassword(page, person.email, person.password)
  await expectAt(page, '/customer')
  await forgetSession(page.context())

  // The same network as the marked browser, then another one.
  for (const from of [address, newAddress()]) {
    const thief = await newVisitor({ address: from })
    await thief.goto('/login')
    for (let tries = 1; tries <= 5; tries++) {
      await givePassword(thief, { email: person.email, password: WRONG })
      await expectWrong(thief)
    }
    await givePassword(thief, person)
    await expectFault(field(main(thief), 'Password'), pausedText)
    await runJobs()
  }

  await tryPassword(page, person.email, person.password)
  await expectAt(page, '/customer')
  const other = await newVisitor()
  await tryPassword(other, person.email, person.password)
  await expectAt(other, '/customer')

  const mail = await lastMail(person.email, 'pause_notice')
  expect(mail.text).toContain('Your account stays closed to them')
  expect(await mailCount(person.email, 'pause_notice')).toBe(1)
})

test('SC-004: of 20 wrong passwords at the same moment, five are looked at', async ({ newVisitor }) => {
  const person = await makePerson()
  const address = newAddress()
  // A form without scripts is a plain request, so it can be sent 20 times at once.
  const page = await newVisitor({ address, javaScriptEnabled: false })
  await page.goto('/login')
  await field(main(page), 'Email').fill(person.email)
  await field(main(page), 'Password').fill(WRONG)
  const fields = await main(page)
    .getByRole('button', { name: 'Sign In', exact: true })
    .evaluate((button: HTMLButtonElement) =>
      [...new FormData(button.form ?? undefined, button)].map(([name, value]) => [name, String(value)]),
    )
  const send = async (password: string) => {
    const answer = await page.request.post('/login', {
      headers: { origin: SITE_URL, 'x-forwarded-for': address },
      multipart: Object.fromEntries(
        fields.map(([name, value]) => [name, value === WRONG ? password : value]),
      ),
      maxRedirects: 0,
    })
    return answer.text()
  }
  const answers = await Promise.all(Array.from({ length: 20 }, () => send(WRONG)))
  const textOf = (html: string) =>
    html
      .slice(Math.max(0, html.indexOf('<main')))
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 300)
  // Each answer by its sentence, so that a wrong count says what the others were.
  const sentences = [SAYS.wrongPassword, SAYS.paused, TELLS.down]
  const said = answers.map(
    (html) => sentences.find((sentence) => html.includes(sentence)) ?? `something else: ${textOf(html)}`,
  )
  const count = (sentence: string) => said.filter((one) => one === sentence).length
  const all = [...new Set(said)].map((sentence) => `${count(sentence)} x ${sentence}`).join('\n')
  expect(count(SAYS.wrongPassword), all).toBe(5)
  expect(count(SAYS.paused), all).toBe(15)
  expect(await send(person.password)).toContain(SAYS.paused)
})

// Scenario 2 -----------------------------------------------------------------------------------------------

test('scenario 2: 50 wrong passwords in an hour from many visitors pause all browsers without the mark', async ({
  page,
  newVisitor,
}) => {
  const person = await makePerson()
  await tryPassword(page, person.email, person.password)
  await expectAt(page, '/customer')
  await forgetSession(page.context())

  const thief = await newVisitor()
  await tryPassword(thief, person.email)
  await expectWrong(thief)
  // 48 more, each from a network of its own.
  await sql(`insert into public.sign_in_events (at, kind, result, user_id, address_hash, ip)
    select now() - n * interval '1 minute', 'password', 'wrong', e.user_id, e.address_hash,
           '198.19.0.0'::inet + n
      from generate_series(1, 48) n,
           (select user_id, address_hash from public.sign_in_events
             where kind = 'password' and result = 'wrong' and user_id in (${idList([person.id])})) e`)
  // These are 49, so the next one is still looked at.
  const fiftieth = await newVisitor()
  await tryPassword(fiftieth, person.email)
  await expectWrong(fiftieth)

  const stranger = await newVisitor()
  await tryPassword(stranger, person.email, person.password)
  await expectFault(field(main(stranger), 'Password'), pausedText)
  await tryPassword(page, person.email, person.password)
  await expectAt(page, '/customer')
})

// Scenario 3, and the page behind the email -----------------------------------------------------------------

/** The sealed link that signs out everywhere. */
function signOutLinkIn({ html }: Mail): string {
  const href = /href="([^"]*\/auth\/signed-out-everywhere[^"]*)"/.exec(html)?.[1]?.replaceAll('&amp;', '&')
  if (!href) throw new Error('The email holds no link to sign out everywhere')
  return href
}
const EVERYWHERE = 'Sign out everywhere'
const everywhere = (page: Page) => main(page).getByRole('button', { name: EVERYWHERE, exact: true })
/** What to do next. */
const expectNewPassword = (page: Page) =>
  expect(main(page).getByRole('link', { name: 'Set a new password', exact: true })).toHaveAttribute(
    'href',
    /^\/reset-password(\?|$)/,
  )
/** A link that is no good may say so when it is opened, or after the press that it takes to find out. */
async function expectNoGood(page: Page, link: string) {
  await page.goto(link)
  const old = main(page).getByText(TELLS.oldLink)
  await expect(old.or(everywhere(page))).toBeVisible()
  if (await everywhere(page).isVisible()) await everywhere(page).click()
  await expect(old).toBeVisible()
}
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1'

/** Gets the link by email, as somebody does whose account was opened in a new browser. */
async function linkByEmail(
  person: Person,
  kind: 'new_device' | 'password_changed',
  browser: () => Promise<Page>,
) {
  if (kind === 'password_changed') {
    const { error } = await asServer().auth.admin.updateUserById(person.id, {
      password: `${person.password}-2`,
    })
    if (error) throw error
  } else {
    for (const page of [await browser(), await browser()]) {
      await tryPassword(page, person.email, person.password)
      await expectAt(page, '/customer')
    }
  }
  await runJobs()
  return signOutLinkIn(await lastMail(person.email, kind))
}

test('scenario 3: a new browser is told by email, the first one and a known one are not', async ({
  page,
  newVisitor,
}) => {
  const person = await makePerson()
  for (let times = 1; times <= 2; times++) {
    await tryPassword(page, person.email, person.password)
    await expectAt(page, '/customer')
    await forgetSession(page.context())
  }
  await runJobs()
  expect(await mailCount(person.email)).toBe(0)

  const phone = await newVisitor({ userAgent: IPHONE })
  await tryPassword(phone, person.email, person.password)
  await expectAt(phone, '/customer')
  await runJobs()
  const mail = await lastMail(person.email, 'new_device')
  expect(mail.subject).toBe('New sign-in to your account')
  expect(mail.text).toContain('Device: Safari on iPhone')
  expect(mail.text).toMatch(/Time: \w+ \d{1,2}, \d{4}/)
  expect(new URL(signOutLinkIn(mail)).origin).toBe(SITE_URL)
  expect(await mailCount(person.email)).toBe(1)
})

for (const scripts of [true, false]) {
  for (const kind of ['new_device', 'password_changed'] as const) {
    test(`scenario 3: the link of ${kind} signs out everywhere with one press, and again until it ends, with scripts ${scripts ? 'on' : 'off'}`, async ({
      page,
      newVisitor,
      request,
    }) => {
      const person = await makePerson()
      const link = await linkByEmail(person, kind, newVisitor)
      const password = kind === 'password_changed' ? `${person.password}-2` : person.password
      const [first, second] = [await newVisitor(), await newVisitor()]
      for (const device of [first, second]) {
        await bringSession(device.context(), (await signIn({ ...person, password })).session)
      }
      // Programs that look into every email open the link, more than once.
      for (let visit = 0; visit < 3; visit++) expect((await request.get(link)).status()).toBe(200)
      await request.head(link)
      expect(await isSignedIn(first.context())).toBe(true)

      // Somebody else is signed in on the device on which the email is read.
      const reader = await newVisitor({ javaScriptEnabled: scripts })
      await bringSession(reader.context(), (await signIn(await makePerson())).session)
      await reader.goto(link)
      await expect(heading(reader)).toBeVisible()
      await expect(everywhere(reader)).toBeVisible()
      // The page names nobody: whoever finds the email learns no more than it says.
      if (scripts) await expectAccessible(reader)
      await everywhere(reader).click()
      await expect(everywhere(reader)).toHaveCount(0)
      await expectNewPassword(reader)
      if (scripts) await expectAccessible(reader)

      for (const device of [first, second]) expect(await isSignedIn(device.context())).toBe(false)
      expect(await isSignedIn(reader.context())).toBe(true)
      const left = `select count(*) from public.browser_marks where user_id in (${idList([person.id])})`
      expect(await sql(left)).toEqual(['0'])

      // Nothing remembers used links (research R14): opening alone does nothing again, a press does.
      await tryPassword(page, person.email, password)
      await expectAt(page, '/customer')
      await reader.goto(link)
      await expect(everywhere(reader)).toBeVisible()
      expect(await isSignedIn(page.context())).toBe(true)
      await everywhere(reader).click()
      await expect(everywhere(reader)).toHaveCount(0)
      await expectNewPassword(reader)
      expect(await isSignedIn(page.context())).toBe(false)
    })
  }
}

test('a new password after "It was not me" is not asked for with the address of somebody else who is signed in here', async ({
  page,
  newVisitor,
}) => {
  const [person, other] = [await makePerson(), await makePerson()]
  const link = await linkByEmail(person, 'password_changed', newVisitor)
  await bringSession(page.context(), (await signIn(other)).session)
  await page.goto(link)
  await press(main(page), EVERYWHERE)
  await main(page).getByRole('link', { name: 'Set a new password', exact: true }).click()
  await expectAt(page, '/reset-password')
  await expect(addressField(page, ASKS['/reset-password'])).toHaveValue('')
  expect(await isSignedIn(page.context())).toBe(true)
})

test('a damaged link to sign out everywhere says so', async ({ page }) => {
  for (const query of ['?token=damaged', '?token=', '']) {
    await expectNoGood(page, `/auth/signed-out-everywhere${query}`)
  }
})

test('a link to sign out everywhere stays good when the service was down', async ({ page, newVisitor }) => {
  const person = await makePerson()
  const link = await linkByEmail(person, 'password_changed', newVisitor)
  const device = await newVisitor()
  await bringSession(
    device.context(),
    (await signIn({ ...person, password: `${person.password}-2` })).session,
  )
  await page.goto(link)
  await whileDown(async () => {
    await press(main(page), EVERYWHERE)
    await expect(main(page)).toContainText('That did not work just now. Please try again in a few minutes.', {
      timeout: 15_000,
    })
  })
  await expect(main(page)).toContainText(HELP)
  await page.goto(link)
  await press(main(page), EVERYWHERE)
  await expect(everywhere(page)).toHaveCount(0)
  await expectNewPassword(page)
  expect(await isSignedIn(device.context())).toBe(false)
})

// Scenario 5 -----------------------------------------------------------------------------------------------

test('scenario 5: three emails of one kind in an hour for one address, and the newest code stays good', async ({
  newVisitor,
}) => {
  const { email } = await makePerson()
  // Four visitors who did nothing else, so that only the address counts.
  for (let times = 1; times <= 4; times++) {
    const address = newAddress()
    const page = await newVisitor({ address })
    await page.goto('/login')
    await askForEmail(page, email)
    await expectSent(page, email)
    expect(await lastRequest(address)).toBe(times <= 3 ? 'ok' : 'refused')
    await expect.poll(() => mailCount(email, 'sign_in')).toBe(Math.min(times, 3))
    if (times === 4) {
      await giveCode(page, codeIn(await lastMail(email, 'sign_in')))
      await expectAt(page, '/customer')
    }
  }
  // Another kind has its own count.
  const page = await newVisitor()
  await page.goto('/reset-password')
  await askForEmail(page, email, '/reset-password')
  await expectSent(page, email)
  await expect.poll(() => mailCount(email, 'reset')).toBe(1)
})

test('scenario 5: after 20 emails in an hour a visitor gets the same screen and no email', async ({
  page,
  address,
}) => {
  await askedBefore(address, 19)
  for (const answer of ['ok', 'refused']) {
    const email = newEmail()
    await page.goto('/login')
    await expect(robotCheck(page, ASKS['/login'])).toHaveValue(/^pass\./)
    await askForEmail(page, email)
    await expectSent(page, email)
    expect(await lastRequest(address)).toBe(answer)
  }
})

// The check against robots (FR-028, research R8) -------------------------------------------------------------

const FORMS = Object.entries(ASKS) as [Asks, string][]

test('nobody sees the robot check before there is a reason, and nothing of Cloudflare is loaded', async ({
  page,
  address,
}) => {
  const asked: string[] = []
  page.on('request', (request) => {
    if (/(^|\.)cloudflare\.com$/.test(new URL(request.url()).hostname)) asked.push(request.url())
  })
  // One short of the three that count, and more that are older than an hour.
  await askedBefore(address, 2)
  await askedBefore(address, 5, '61 minutes')
  for (const [path, name] of FORMS) {
    await page.goto(path)
    await expect(main(page).getByRole('button', { name, exact: true })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await expect(robotCheck(page, name)).toHaveCount(0)
  }
  expect(asked).toEqual([])
})

test('after three requests for an email in an hour, each form that sends one has the check', async ({
  page,
  address,
}) => {
  await askedBefore(address, 3)
  for (const [path, name] of FORMS) {
    await page.goto(path)
    await expect(robotCheck(page, name)).toHaveValue(/^pass\./)
  }
  await page.goto('/login')
  await expect(robotCheck(page, ASKS['/login'])).toHaveCount(1)
  await expectAccessible(page)
})

test('after three failed tries the sign-in form has the check, and a new token for each try', async ({
  page,
  newVisitor,
}) => {
  const person = await makePerson()
  const check = robotCheck(page, 'Sign In')
  await page.goto('/login')
  // Different addresses: it is the visitor who looks suspicious.
  for (const email of [newEmail(), newEmail()]) {
    await givePassword(page, { email, password: WRONG })
    await expectWrong(page)
    await expect(check).toHaveCount(0)
  }
  await givePassword(page, { email: person.email, password: WRONG })
  await expectWrong(page)
  // On the page that is open, without loading it again.
  await expect(check).toHaveValue(/^pass\./)
  const token = await check.inputValue()
  await givePassword(page, { email: person.email, password: WRONG })
  await expectWrong(page)
  // Each works once.
  await expect(check).not.toHaveValue(token)
  await expect(check).toHaveValue(/^pass\./)
  await givePassword(page, person)
  await expectAt(page, '/customer')

  const other = await newVisitor()
  await other.goto('/login')
  await expect(field(main(other), 'Password')).toBeVisible()
  await expect(robotCheck(other, 'Sign In')).toHaveCount(0)
})

test('from 50 emails asked for in a day on, everybody has the check', async ({ newVisitor }) => {
  const today = async () => Number((await sql('select public.email_requests_today()'))[0])
  const before = await today()
  expect(before, 'emails asked for today outside the flows: this test needs fewer than 49').toBeLessThan(49)
  await askedBefore(newAddress(), 49 - before, '0 minutes')
  expect(await today()).toBe(49)

  const early = await newVisitor()
  await early.goto('/login')
  await expect(field(main(early), 'Password')).toBeVisible()
  await expect(robotCheck(early, ASKS['/login'])).toHaveCount(0)

  // The fiftieth counts whether or not its address is known.
  const email = newEmail()
  await early.goto('/reset-password')
  await askForEmail(early, email, '/reset-password')
  await expectSent(early, email)
  expect(await today()).toBe(50)
  const late = await newVisitor()
  for (const [path, name] of FORMS) {
    await late.goto(path)
    await expect(robotCheck(late, name)).toHaveValue(/^pass\./)
  }
})

/**
 * One visitor who tries one password after another at many addresses never gets to five at one of them. So ten wrong
 * ones in an hour over all addresses pause the password too, unless the form brings a passed check.
 */
for (const robots of ['refuse', 'blocked', 'pass'] as const) {
  const passes = robots === 'pass'
  test(`ten wrong passwords at different addresses ${passes ? 'pause nothing with a passed check' : `pause the password when the check is: ${robots}`}`, async ({
    page,
    address,
    newVisitor,
  }) => {
    const person = await makePerson()
    // The person's own browser, in the same network.
    await tryPassword(page, person.email, person.password)
    await expectAt(page, '/customer')
    await forgetSession(page.context())

    const thief = await newVisitor({ address })
    await answerRobotCheck(thief.context(), robots)
    await thief.goto('/login')
    const check = robotCheck(thief, 'Sign In')
    let token = ''
    const send = async (email: string, password: string) => {
      // The form that is sent has its own token, as soon as there is a check.
      if (passes && token) await expect(check).not.toHaveValue(token)
      if (passes && (await check.count()) > 0) {
        await expect(check).toHaveValue(/^pass\./)
        token = await check.inputValue()
      }
      await givePassword(thief, { email, password })
    }
    const known = await makePerson()
    for (let tries = 1; tries <= 10; tries++) {
      // Each address once, half of them with an account.
      await send(tries % 2 ? newEmail() : (await makePerson()).email, WRONG)
      await expectWrong(thief)
      if (tries >= 3 && robots !== 'blocked') await expect(check).toHaveValue(new RegExp(`^${robots}\\.`))
      await expect(field(main(thief), 'Email')).not.toHaveValue('')
    }

    const unknown = newEmail()
    if (passes) {
      await send(unknown, WRONG)
      await expectWrong(thief)
      await send(known.email, known.password)
      await expectAt(thief, '/customer')
    } else {
      // The same for an address without an account and for one with the right password.
      for (const { email, password } of [{ email: unknown, password: WRONG }, known]) {
        await send(email, password)
        await expectFault(field(main(thief), 'Password'), pausedVisitorText)
        expect(await isSignedIn(thief.context())).toBe(false)
      }
      // The email stays open, its code too.
      await askForEmail(thief, known.email)
      await expectSent(thief, known.email)
      await giveCode(thief, codeIn(await lastMail(known.email, 'sign_in')))
      await expectAt(thief, '/customer')
    }

    await tryPassword(page, person.email, person.password)
    await expectAt(page, '/customer')
    const other = await newVisitor()
    await tryPassword(other, person.email, person.password)
    await expectAt(other, '/customer')

    if (robots === 'blocked') {
      // An hour later the visitor begins anew.
      await sql(`update public.sign_in_events set at = at - interval '61 minutes' where ip = '${address}'`)
      const later = await newVisitor({ address })
      await tryPassword(later, known.email, known.password)
      await expectAt(later, '/customer')
    }
  })
}

/**
 * A visitor who asked ten times in an hour has used up half of the limit. Only a passed check opens the other half;
 * everybody else sees the same screen, gets no email, and keeps the other ways.
 */
const ANSWERS: [string, Robots, boolean][] = [
  ['a person', 'pass', true],
  ['a robot', 'refuse', true],
  ['somebody while Cloudflare does not answer', 'hang', true],
  ['somebody whose browser does not load the check', 'blocked', true],
  ['somebody without scripts', 'pass', false],
]
for (const [who, robots, scripts] of ANSWERS) {
  const passes = robots === 'pass' && scripts
  test(`the check decides which limits count: ${who} gets ${passes ? 'an email' : 'none'} beyond half`, async ({
    newVisitor,
  }) => {
    const person = await makePerson()
    const address = newAddress()
    const page = await newVisitor({ address, javaScriptEnabled: scripts })
    await answerRobotCheck(page.context(), robots)
    await askedBefore(address, 9)
    for (const count of [10, 11]) {
      await page.goto('/login')
      const check = robotCheck(page, ASKS['/login'])
      if (scripts && robots !== 'blocked') await expect(check).toHaveValue(new RegExp(`^${robots}\\.`))
      else await expect(check).toHaveCount(0)
      await askForEmail(page, person.email)
      // Also when Cloudflare hangs, nobody waits long.
      await expect(page).toHaveURL((url) => url.pathname === '/login/code', { timeout: 15_000 })
      await expectSent(page, person.email)
      expect(await requestCount(address)).toBe(count)
      expect(await lastRequest(address)).toBe(count === 10 || passes ? 'ok' : 'refused')
    }
    await expect.poll(() => mailCount(person.email, 'sign_in')).toBe(passes ? 2 : 1)

    // No check shuts anybody out of their own account.
    await tryPassword(page, person.email, person.password)
    // Our server waits five seconds for Cloudflare.
    await expect(page).toHaveURL((url) => url.pathname === '/customer', { timeout: 15_000 })
    expect(await isSignedIn(page.context())).toBe(true)
  })
}
