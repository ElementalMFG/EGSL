// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { prerender } from 'react-dom/static'
import { screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ContactPage from '@/app/(site)/contact/page'
import SiteLayout from '@/app/(site)/layout'
import HomePage from '@/app/(site)/page'
import { SiteFrame } from '@/components/shell/site-frame'
import { SiteHeader } from '@/components/shell/site-header'
import { siteNav } from '@/lib/navigation/site-nav'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import type { PublicSettings, PublicSettingsResult } from '@/lib/settings/public-settings'

// Contact details in the frame and on the pages (T013; FR-002, FR-004 to FR-006, FR-020). Rendered as
// the server sends them, so without styles: the small-screen and wide versions of a piece are both here.

const readPublicSettings = vi.hoisted(() => vi.fn<() => Promise<PublicSettingsResult>>())
vi.mock('@/lib/settings/public-settings', () => ({ readPublicSettings }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => '/',
}))

const PHONE = '+1 (555) 010-0100'
const EMAIL = 'sample@example.com'
const FACEBOOK = 'https://www.facebook.com/sample'
const INSTAGRAM = 'https://www.instagram.com/sample/'

const complete: PublicSettings = {
  name: 'Sample name',
  tagline: 'Sample tagline',
  phone: PHONE,
  email: EMAIL,
  facebook: FACEBOOK,
  instagram: INSTAGRAM,
}
const given = (changes: Partial<PublicSettings> = {}): PublicSettingsResult => ({
  ok: true,
  settings: { ...complete, ...changes },
})
const unreadable: PublicSettingsResult = { ok: false }

/** Puts the server's HTML for these elements into the document. */
async function show(node: ReactNode) {
  const { prelude } = await prerender(node, {
    // Everything in place, never in a later chunk that a script would move.
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => {
      throw error
    },
  })
  document.body.innerHTML = await new Response(prelude as ReadableStream<Uint8Array>).text()
}

const showFrame = (settings: PublicSettingsResult) =>
  show(
    <SiteFrame nav={siteNav} settings={settings}>
      <h1>Sample page</h1>
    </SiteFrame>,
  )

async function showPage(Page: () => ReactNode | Promise<ReactNode>, settings: PublicSettingsResult) {
  readPublicSettings.mockResolvedValue(settings)
  const props: LayoutProps<'/'> = { children: <Page />, params: Promise.resolve({}) }
  await show(await SiteLayout(props))
}

const links = (area: HTMLElement) => within(area).queryAllByRole('link')
const hrefs = (area: HTMLElement) => links(area).map((link) => link.getAttribute('href') ?? '')
const withScheme = (area: HTMLElement, scheme: string) =>
  hrefs(area).filter((href) => href.startsWith(scheme))
const contactButtons = (area: HTMLElement) => within(area).queryAllByRole('link', { name: 'Contact us' })

function expectPlainText(area: HTMLElement, text: string) {
  const found = within(area).getAllByText(text)
  for (const element of found) expect(element.closest('a, button'), text).toBeNull()
}

beforeEach(() => readPublicSettings.mockReset())
afterEach(() => {
  document.body.innerHTML = ''
})

const FRAME_AREAS = ['banner', 'contentinfo'] as const

describe.each(FRAME_AREAS)('the phone number in the %s', (role) => {
  it('is a call link when it is set', async () => {
    await showFrame(given())
    const area = screen.getByRole(role)
    const calls = links(area).filter((link) => link.getAttribute('href')?.startsWith('tel:'))
    expect(calls).not.toHaveLength(0)
    for (const call of calls) {
      expect(call).toHaveAttribute('href', 'tel:+15550100100')
      expect(call).toHaveAccessibleName(expect.stringContaining(PHONE))
    }
    expect(area).not.toHaveTextContent('TODO(owner): phone number')
  })

  it('is a plain TODO(owner) when it is missing', async () => {
    await showFrame(given({ phone: null }))
    const area = screen.getByRole(role)
    expectPlainText(area, 'TODO(owner): phone number')
    expect(withScheme(area, 'tel:')).toEqual([])
  })

  it('is left out when the settings cannot be read', async () => {
    await showFrame(unreadable)
    const area = screen.getByRole(role)
    expect(area).not.toHaveTextContent('TODO(owner)')
    expect(withScheme(area, 'tel:')).toEqual([])
  })
})

describe('the email address in the footer', () => {
  it('is a mail link when it is set', async () => {
    await showFrame(given())
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: EMAIL })).toHaveAttribute('href', `mailto:${EMAIL}`)
    expect(footer).not.toHaveTextContent('TODO(owner)')
  })

  it('is a plain TODO(owner) when it is missing', async () => {
    await showFrame(given({ email: null }))
    const footer = screen.getByRole('contentinfo')
    expectPlainText(footer, 'TODO(owner): email address')
    expect(withScheme(footer, 'mailto:')).toEqual([])
  })

  it('is left out when the settings cannot be read', async () => {
    await showFrame(unreadable)
    expect(withScheme(screen.getByRole('contentinfo'), 'mailto:')).toEqual([])
    expect(document.body).not.toHaveTextContent('TODO(owner)')
  })
})

describe('the contact button in the header', () => {
  it.each([
    ['everything is set', given()],
    ['the phone number and email are missing', given({ phone: null, email: null })],
    ['the settings cannot be read', unreadable],
  ])('leads to the contact page when %s', async (_case, settings) => {
    await showFrame(settings)
    const buttons = contactButtons(screen.getByRole('banner'))
    expect(buttons).not.toHaveLength(0)
    for (const button of buttons) expect(button).toHaveAttribute('href', '/contact')
  })
})

describe('the social profiles in the footer', () => {
  const profiles = () => withScheme(screen.getByRole('contentinfo'), 'http')

  it.each([
    ['both', given(), [FACEBOOK, INSTAGRAM]],
    ['only Facebook', given({ instagram: null }), [FACEBOOK]],
    ['only Instagram', given({ facebook: null }), [INSTAGRAM]],
    ['none, when neither is valid', given({ facebook: null, instagram: null }), []],
    ['none, when the settings cannot be read', unreadable, []],
  ])('are %s', async (_case, settings, expected) => {
    await showFrame(settings)
    expect(profiles().toSorted()).toEqual(expected)
  })

  it('are named', async () => {
    await showFrame(given())
    const footer = screen.getByRole('contentinfo')
    expect(within(footer).getByRole('link', { name: /Facebook/ })).toHaveAttribute('href', FACEBOOK)
    expect(within(footer).getByRole('link', { name: /Instagram/ })).toHaveAttribute('href', INSTAGRAM)
  })
})

describe('the business name', () => {
  it.each([
    ['comes from the settings', given(), complete.name],
    ['is the confirmed one when the settings cannot be read', unreadable, CONFIRMED_NAME],
  ])('%s', async (_case, settings, name) => {
    await showFrame(settings)
    expect(screen.getByRole('contentinfo')).toHaveTextContent(name)
    const banner = within(screen.getByRole('banner'))
    // On a phone the logo is a short "EG"; the wide one carries the name.
    const home = banner.getAllByRole('link', { name: (link) => link.includes(name) && link.endsWith('home') })
    for (const link of home) expect(link).toHaveAttribute('href', '/')
  })
})

describe('the home page', () => {
  it.each([
    ['from the settings', given(), complete.name, complete.tagline],
    ['confirmed when the settings cannot be read', unreadable, CONFIRMED_NAME, CONFIRMED_TAGLINE],
  ])('shows the name and tagline %s, and a contact button', async (_case, settings, name, tagline) => {
    await showPage(HomePage, settings)
    const main = screen.getByRole('main')
    expect(within(main).getByRole('heading', { level: 1 })).toHaveAccessibleName(name)
    expect(within(main).getByText(tagline)).toBeInTheDocument()
    expect(contactButtons(main)[0]).toHaveAttribute('href', '/contact')
  })
})

describe('the contact page', () => {
  it('shows every detail as a link', async () => {
    await showPage(ContactPage, given())
    const main = screen.getByRole('main')
    expect(within(main).getByRole('link', { name: PHONE })).toHaveAttribute('href', 'tel:+15550100100')
    expect(within(main).getByRole('link', { name: EMAIL })).toHaveAttribute('href', `mailto:${EMAIL}`)
    expect(withScheme(main, 'http').toSorted()).toEqual([FACEBOOK, INSTAGRAM])
  })

  it('shows a plain TODO(owner) for a missing phone number and email, and leaves out missing profiles', async () => {
    await showPage(ContactPage, given({ phone: null, email: null, facebook: null, instagram: null }))
    const main = screen.getByRole('main')
    expectPlainText(main, 'TODO(owner): phone number')
    expectPlainText(main, 'TODO(owner): email address')
    expect(hrefs(main).filter((href) => /^(tel|mailto|http)/.test(href))).toEqual([])
  })

  it('still shows a page with its heading when the settings cannot be read', async () => {
    await showPage(ContactPage, unreadable)
    const main = screen.getByRole('main')
    expect(within(main).getByRole('heading', { level: 1, name: 'Contact us' })).toBeInTheDocument()
    expect(main).not.toHaveTextContent('TODO(owner)')
    expect(hrefs(main).filter((href) => /^(tel|mailto|http)/.test(href))).toEqual([])
  })
})

describe('the account and basket places in the header', () => {
  const controls = () => {
    const banner = within(screen.getByRole('banner'))
    return [...banner.queryAllByRole('link'), ...banner.queryAllByRole('button')].map(
      (control) => control.outerHTML,
    )
  }

  it('show what they are given, and nothing when empty', async () => {
    await show(<SiteHeader nav={siteNav} settings={given()} />)
    const empty = controls()
    expect(empty).not.toHaveLength(0)
    expect(screen.getByRole('banner')).not.toHaveTextContent(/account|sign.?in|log.?in|basket|cart/i)

    await show(
      <SiteHeader
        nav={siteNav}
        settings={given()}
        accountSlot={<a href="/sample-account">Sample account</a>}
        basketSlot={<button type="button">Sample basket</button>}
      />,
    )
    const banner = within(screen.getByRole('banner'))
    expect(banner.getAllByRole('link', { name: 'Sample account' })).not.toHaveLength(0)
    expect(banner.getAllByRole('button', { name: 'Sample basket' })).not.toHaveLength(0)
    expect(controls().filter((control) => !/Sample (account|basket)/.test(control))).toHaveLength(
      empty.length,
    )
  })
})
