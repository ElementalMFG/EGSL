// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomePage from '@/app/(site)/page'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'
import { complete, given, showInFrame, unreadable } from '../support/public-page'

// The home page as the server sends it, without styles (T040, moved from tests/shell; FR-017).

const readPublicSettings = vi.hoisted(() => vi.fn<() => Promise<PublicSettingsResult>>())
vi.mock('@/lib/settings/public-settings', () => ({ readPublicSettings }))
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => '/',
}))

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the home page', () => {
  it.each([
    ['from the settings', given(), complete.name, complete.tagline],
    ['confirmed when the settings cannot be read', unreadable, CONFIRMED_NAME, CONFIRMED_TAGLINE],
  ])('shows the name and tagline %s, and a contact button', async (_case, settings, name, tagline) => {
    readPublicSettings.mockResolvedValue(settings)
    await showInFrame(HomePage)
    const main = screen.getByRole('main')
    expect(within(main).getByRole('heading', { level: 1 })).toHaveAccessibleName(name)
    expect(within(main).getByText(tagline)).toBeInTheDocument()
    expect(within(main).getAllByRole('link', { name: 'Contact us' })[0]).toHaveAttribute('href', '/contact')
  })
})
