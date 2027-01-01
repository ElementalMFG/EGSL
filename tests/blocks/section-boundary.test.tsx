// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import {
  AppRouterContext,
  type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime'
import { Activity, use } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SectionBoundary } from '@/components/blocks/section-boundary'

// Where the focus goes after "Try again" in a section when its page is left meanwhile: Next.js keeps it in a
// hidden <Activity>. What a visitor sees of a fault is in e2e/errors.spec.ts.

/** The server's answer to "Try again": it comes when the test says so. */
let answer = Promise.withResolvers<void>()
let asked = false

const router = { refresh: () => (asked = true) } as unknown as AppRouterInstance

function Part() {
  if (!asked) throw new Error('planted')
  use(answer.promise)
  return <p>Sample contents</p>
}

const page = (mode: 'visible' | 'hidden') => (
  <AppRouterContext value={router}>
    <Activity mode={mode}>
      <section>
        <h2>Sample section</h2>
        <SectionBoundary title="Sample fault">
          <Part />
        </SectionBoundary>
      </section>
    </Activity>
  </AppRouterContext>
)

// Not userEvent: it does not wait for React, which then misses the answer.
const press = () =>
  act(async () => {
    const button = screen.getByRole('button', { name: 'Try again' })
    button.focus()
    button.click()
  })
const answerNow = () => act(async () => answer.resolve())

beforeEach(() => {
  asked = false
  answer = Promise.withResolvers()
  // React writes every caught error to the console.
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('"Try again" in a section', () => {
  it('moves the focus to the heading when the contents are there', async () => {
    render(page('visible'))
    await press()
    expect(screen.getByRole('button', { name: 'Trying again' })).toHaveFocus()
    await answerNow()
    expect(screen.getByText('Sample contents')).toBeVisible()
    expect(screen.getByRole('heading')).toHaveFocus()
  })

  it('takes no focus when the visitor left the page while it waited, and comes back', async () => {
    const { rerender } = render(page('visible'))
    await press()
    expect(screen.getByRole('button', { name: 'Trying again' })).toHaveFocus()
    await act(async () => rerender(page('hidden')))
    // A browser takes the focus away from what is hidden.
    act(() => (document.activeElement as HTMLElement).blur())
    await act(async () => rerender(page('visible')))
    expect(document.body, 'on the way back').toHaveFocus()
    await answerNow()
    expect(screen.getByText('Sample contents')).toBeVisible()
    expect(document.body, 'when the contents are there').toHaveFocus()
  })
})
