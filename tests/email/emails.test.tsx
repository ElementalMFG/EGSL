// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { EMAIL_KINDS, renderEmail } from '@/emails'
import { CASES, CODE, SAMPLES, sender } from './samples'

// 006 T020: every email of FR-023, as HTML and as text.

const TOKENS = readFileSync(`${import.meta.dirname}/../../app/globals.css`, 'utf8')
const WITH_CODE = ['sign_in', 'sign_up', 'account_exists', 'reset']

/**
 * All that an email gets to know: made by us, or the address of an admin (tests/jobs/run.test.ts). Never add what a
 * person can type, such as a name.
 */
const OUR_WORDS = [
  ...['code', 'link', 'signOutLink', 'provider', 'when', 'device', 'date', 'ended'],
  ...['of', 'about', 'self', 'by', 'change'],
]

/** The emails of FR-023, and the one about a dead set-up code (US1, scenario 7). */
const SPEC: Record<string, string[]> = {
  'sign-in': ['sign_in'],
  confirm: ['sign_up'],
  reset: ['reset'],
  'you already have an account': ['account_exists'],
  'password changed': ['password_changed'],
  'way to sign in added': ['provider_added'],
  'email address changed': ['new_address', 'email_changed'],
  'code app added or removed': ['admin_app_changed'],
  'admin added or removed': ['admin_added', 'admin_removed'],
  'code apps reset': ['admin_reset'],
  'password paused, code entry paused': ['pause_notice'],
  'new device': ['new_device'],
  welcome: ['welcome'],
  'daily emails nearly used up': ['email_allowance'],
  'provider key ends soon': ['provider_key_ends'],
  'set-up code ended': ['setup_code_dead'],
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].toSorted((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}
const hex = (color: string) => {
  const parts = color.match(/\d+/g)
  return parts && color.startsWith('rgb')
    ? `#${parts
        .slice(0, 3)
        .map((part) => Number(part).toString(16).padStart(2, '0'))
        .join('')}`
    : color
}

it('there is an email for everything FR-023 names, and no other', () => {
  expect(EMAIL_KINDS.toSorted()).toEqual(Object.values(SPEC).flat().toSorted())
  expect(Object.keys(SAMPLES).toSorted()).toEqual(EMAIL_KINDS.toSorted())
})

describe.each(CASES)('%s', (_, kind, props) => {
  let email: Awaited<ReturnType<typeof renderEmail>>
  let page: Document
  beforeAll(async () => {
    email = await renderEmail(kind, props, sender)
    page = new DOMParser().parseFromString(email.html, 'text/html')
  })
  /** The nearest value that an element or one above it has inline. */
  const inherited = (element: Element, property: 'color' | 'backgroundColor' | 'fontSize') => {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const value = (at as HTMLElement).style?.[property]
      if (value && value !== 'inherit') return value
    }
    return ''
  }
  const shown = () =>
    [...page.body.querySelectorAll('*')].filter(
      (element) =>
        !element.closest('[style*="display:none"]') &&
        [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim()),
    )

  it('says what it is, why it came and who sent it, in HTML and in text', () => {
    expect(page.title).toBe(email.subject)
    expect(page.querySelectorAll('h1')).toHaveLength(1)
    for (const text of [page.body.textContent!, email.text]) {
      expect(text).toMatch(/you get this email/i)
      expect(text).toContain(sender.name)
      expect(text).toContain(sender.phone)
      expect(text).toContain(sender.email)
    }
    expect(page.documentElement.lang).toBe('en')
  })

  // spec.md, edge cases: somebody can write a link into their name.
  it('shows nothing that a person typed', async () => {
    const typed = 'Free prize at https://evil.example.test'
    const given = new Proxy(props as object, {
      get: (known, prop) =>
        typeof prop === 'symbol' || OUR_WORDS.includes(prop) ? Reflect.get(known, prop) : typed,
    })
    const { subject, text, html } = await renderEmail(kind, given as never, sender)
    for (const part of [subject, text, html]) expect(part).not.toMatch(/prize|evil/)
    expect({ subject, text, html }).toEqual(email)
  })

  it('has at most one button, and its link in text too', () => {
    const buttons = [...page.querySelectorAll<HTMLElement>('a')].filter(
      ({ style }) => hex(style.backgroundColor) === '#00ff88',
    )
    expect(buttons.length).toBeLessThanOrEqual(1)
    for (const button of buttons) {
      const href = button.getAttribute('href')!
      expect([...page.querySelectorAll('a')].filter((link) => link.textContent === href)).toHaveLength(1)
      expect(email.text.split(href)).toHaveLength(2)
    }
  })

  it('is readable: 16 px or more, contrast of at least 4.5, colours of the site only', () => {
    expect(shown().length).toBeGreaterThan(5)
    for (const element of shown()) {
      expect(Number.parseInt(inherited(element, 'fontSize'), 10)).toBeGreaterThanOrEqual(16)
      expect(
        contrast(hex(inherited(element, 'color')), hex(inherited(element, 'backgroundColor'))),
      ).toBeGreaterThanOrEqual(4.5)
    }
    // Without the layers for Gmail, whose white is never seen.
    const html = email.html.replace(/<style>.*?<\/style>/s, '')
    for (const colour of new Set(html.match(/#[0-9a-f]{6}\b/gi))) expect(TOKENS).toContain(colour)
  })

  it('holds its dark background, and is whole without pictures', () => {
    expect(page.querySelector('meta[name="color-scheme"]')?.getAttribute('content')).toBe('dark')
    expect(page.body.getAttribute('bgcolor')).toBe('#000000')
    const pictures = [...page.querySelectorAll('img')]
    expect(pictures.map(({ src }) => src)).toEqual(['https://site.example.test/brand/eg-wordmark.png'])
    // Without it, its place says the name in the same size of letters: large, bold and light.
    expect(pictures[0]!.alt).toBe(sender.name)
    expect(pictures[0]!.style).toMatchObject({ fontWeight: '700', color: 'rgb(250, 250, 250)' })
    expect(Number.parseInt(pictures[0]!.style.fontSize, 10)).toBeGreaterThanOrEqual(24)
    // Beside the picture the name would stand twice: only the last lines have it.
    expect(page.body.textContent!.split(sender.name)).toHaveLength(2)
    // Nothing else is loaded: no tracking, no fonts.
    expect(email.html).not.toMatch(/<link|<script|@import|url\(/i)
  })

  it('leaves out what the settings do not have', async () => {
    const bare = await renderEmail(kind, props, { ...sender, phone: null, email: null })
    for (const text of [bare.html, bare.text]) {
      expect(text).not.toMatch(/TODO|null|undefined|tel:|mailto:|010-0100/)
    }
    expect(email.html + email.text).not.toMatch(/TODO|undefined|\bnull\b/)
  })

  it('has the code where it belongs', () => {
    if (!WITH_CODE.includes(kind)) return expect(email.html).not.toContain('12345678')
    expect(email.subject).not.toMatch(/\d/)
    expect(page.querySelector('[style*="display:none"]')!.textContent).not.toMatch(/\d/)
    // Copied as eight digits, and found as eight digits in the text.
    expect(shown().map(({ parentElement }) => parentElement!.textContent)).toContain(CODE)
    expect(email.text).toMatch(new RegExp(`^${CODE}$`, 'm'))
    expect(email.text).toMatch(/one hour/)
    expect(email.text).toMatch(/you can ignore it/)
  })

  it('is the same again for the same input', async () => {
    expect(await renderEmail(kind, props, sender)).toEqual(email)
  })
})
