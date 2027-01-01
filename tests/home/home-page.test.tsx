// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomePage from '@/app/(site)/page'
import { phoneHref } from '@/lib/settings/contact'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'
import { complete, given, PHONE, showInFrame, unreadable } from '../support/public-page'
import { claimsIn } from './old-claims'

// The home page as the server sends it, without styles (T040, T048; FR-017, US2 scenario 8, SC-012). How it
// looks, and the order of its parts, is in e2e/home.spec.ts; its content in home-content.test.ts.

const readPublicSettings = vi.hoisted(() => vi.fn<() => Promise<PublicSettingsResult>>())
vi.mock('@/lib/settings/public-settings', () => ({ readPublicSettings }))
// Nobody is signed in; the account in the header has flows of its own (e2e/accounts/email.spec.ts).
vi.mock('@/lib/auth/access', () => ({ readAccess: async () => ({ access: 'none', person: null }) }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

/** Shown in place of the real content while it is set. */
const sample = vi.hoisted(() => ({ content: null as object | null }))
vi.mock('@/lib/content/home', async (importOriginal) => {
  const { homeContent } = await importOriginal<{ homeContent: object }>()
  return {
    get homeContent() {
      return sample.content ?? homeContent
    },
  }
})

afterEach(() => {
  document.body.innerHTML = ''
  sample.content = null
})

async function showHome(settings: PublicSettingsResult = given()) {
  readPublicSettings.mockResolvedValue(settings)
  await showInFrame(HomePage)
  return screen.getByRole('main')
}

/** The section under this heading. */
function sectionOf(main: HTMLElement, title: string): HTMLElement {
  const section = within(main).getByRole('heading', { level: 2, name: title }).closest('section')
  if (!section) throw new Error(`"${title}" is in no section`)
  return section
}

describe('the home page', () => {
  it.each([
    ['from the settings', given(), complete.name, complete.tagline],
    ['confirmed when the settings cannot be read', unreadable, CONFIRMED_NAME, CONFIRMED_TAGLINE],
  ])('shows the name and tagline %s, and a contact button', async (_case, settings, name, tagline) => {
    const main = await showHome(settings)
    expect(within(main).getByRole('heading', { level: 1 })).toHaveAccessibleName(name)
    expect(within(main).getByText(tagline)).toBeInTheDocument()
    expect(within(main).getAllByRole('link', { name: 'Contact us' })[0]).toHaveAttribute('href', '/contact')
  })

  it.each(['Sample Sound & Light', 'Sample & Sound & Light', 'Sample Sound'])(
    'writes the name "%s" once for screen readers, as text',
    async (name) => {
      const main = await showHome(given({ name }))
      const titles = within(main).getAllByRole('heading', { level: 1 })
      expect(titles).toHaveLength(1)
      expect(titles[0]).toHaveAccessibleName(name)
      // Text and not a picture, whose alternative text would also be a name.
      const read = main.cloneNode(true) as HTMLElement
      for (const copy of read.querySelectorAll('[aria-hidden="true"]')) copy.remove()
      expect(read.textContent.replace(/\s+/g, ' ').split(name)).toHaveLength(2)
    },
  )

  it('ends with a call to get in touch, with the phone number when there is one', async () => {
    const closing = sectionOf(await showHome(), 'Ready to Get Started?')
    expect(within(closing).getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact')
    expect(within(closing).getByRole('link', { name: PHONE })).toHaveAttribute('href', phoneHref(PHONE))
  })

  it.each([
    ['is missing', given({ phone: null })],
    ['cannot be read', unreadable],
  ])('has no call link in it when the number %s', async (_case, settings) => {
    const closing = sectionOf(await showHome(settings), 'Ready to Get Started?')
    expect(
      within(closing)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/contact'])
  })

  it('has none of the old claims, no emoji and no way into parts that do not exist', async () => {
    const main = await showHome()
    // It must be the finished page: an empty one has no claims either.
    sectionOf(main, 'Ready to Get Started?')
    expect(claimsIn(document.body.innerHTML)).toEqual([])
    expect(main.textContent).not.toMatch(/\p{Emoji_Presentation}|\uFE0F/u)
    for (const name of [/get started/i, /sign (in|up)/i, /create account/i, /get quote/i, /browse/i]) {
      expect(within(main).queryAllByRole('link', { name })).toEqual([])
      expect(within(main).queryAllByRole('button', { name })).toEqual([])
    }
  })
})

describe('the content on the home page', () => {
  const show = () => {
    sample.content = {
      facts: ['Sample fact 1', 'Sample fact 2', 'Sample fact 3', 'Sample fact 4'],
      stats: [
        { label: 'Sample count', value: '1,234' },
        { label: 'Sample missing 1', value: null },
        { label: 'Sample missing 2', value: null },
        { label: 'Sample missing 3', value: null },
      ],
      tiles: [
        { type: 'audio', href: '/sample/audio' },
        { type: 'lighting' },
        { type: 'staging' },
        { type: 'video' },
        { type: 'effects' },
        { type: 'rigging' },
      ],
      services: [
        { title: 'Sample service 1', text: 'Sample text 1', href: '/sample/service' },
        { title: 'Sample service 2', text: 'Sample text 2' },
        { title: 'Sample service 3' },
      ],
    }
    return showHome()
  }

  it('shows the four facts', async () => {
    const main = await show()
    for (const fact of ['Sample fact 1', 'Sample fact 2', 'Sample fact 3', 'Sample fact 4']) {
      expect(within(main).getByText(fact)).toBeInTheDocument()
    }
  })

  it('shows a number in the tile that has one and TODO(owner) in each other tile', async () => {
    const main = await show()
    const tiles = within(main)
      .getAllByText(/^Sample (count|missing \d)$/)
      .map((label) => {
        let tile = label
        while (tile.parentElement && tile.textContent === label.textContent) tile = tile.parentElement
        return tile.textContent.replace(label.textContent, '').trim()
      })
    expect(tiles).toEqual([
      '1,234',
      expect.stringMatching(/^TODO\(owner\)(?!.*Sample)/),
      expect.stringMatching(/^TODO\(owner\)(?!.*Sample)/),
      expect.stringMatching(/^TODO\(owner\)(?!.*Sample)/),
    ])
  })

  it('makes a link only of a tile that has a page', async () => {
    const main = await show()
    expect(within(main).getByRole('link', { name: 'Audio' })).toHaveAttribute('href', '/sample/audio')
    for (const name of ['Lighting', 'Staging', 'Video', 'Effects', 'Rigging']) {
      expect(within(main).getByText(name).closest('a, button')).toBeNull()
    }
  })

  it('makes a link only of a service that has a page, and shows its text only when there is one', async () => {
    const main = await show()
    const link = within(main).getByRole('link', { name: /Sample service 1/ })
    expect(link).toHaveAttribute('href', '/sample/service')
    for (const name of ['Sample service 2', 'Sample service 3']) {
      expect(within(main).getByRole('heading', { level: 3, name }).closest('a, button')).toBeNull()
    }
    expect(within(main).getByText('Sample text 1')).toBeInTheDocument()
    expect(within(main).getByText('Sample text 2')).toBeInTheDocument()
    expect(sectionOfService(main).textContent).not.toMatch(/undefined|null|TODO/)
  })

  const sectionOfService = (main: HTMLElement) =>
    within(main).getByRole('heading', { level: 3, name: 'Sample service 3' }).closest('section')!
})
