// @vitest-environment jsdom
import { useState, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Admins, type AdminRow } from '@/components/admin/admins'
import { CodeApps } from '@/components/admin/code-apps'
import { NewestChange } from '@/components/admin/newest-change'

// 006 T029: a change that is on its way keeps its question, or the set-up code it brings would never be seen.

const actions = vi.hoisted(() => ({ addAdmin: vi.fn(), changeAdmin: vi.fn(), removeOwnApp: vi.fn() }))
vi.mock('@/lib/auth/actions', () => actions)

/** Stands in for the address of the page. */
const browser = vi.hoisted(() => ({ go: (_: string) => {} }))
vi.mock('next/link', () => ({
  default: ({
    href,
    onClick,
    scroll: _scroll,
    prefetch: _prefetch,
    ...props
  }: ComponentProps<'a'> & { scroll?: boolean; prefetch?: boolean }) => (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) browser.go(href ?? '')
        event.preventDefault()
      }}
      {...props}
    />
  ),
}))

const person = (id: string, isMe = false): AdminRow => ({
  id,
  email: `${id}@example.test`,
  name: null,
  isMe,
  finished: true,
  apps: 2,
  lastSignIn: 'Never',
})
const ROWS = [person('me', true), person('bob'), person('carol')]
const APPS = ['Phone', 'Tablet'].map((name) => ({ id: name, name, added: 'today' }))

/** The Team page with both lists, as app/admin/team/page.tsx puts them together. */
function Team() {
  const [address, setAddress] = useState('/admin/team')
  useState(() => (browser.go = setAddress))
  const query = new URLSearchParams(address.split('?')[1])
  const what = (['remove', 'reset'] as const).find((one) => query.has(one))
  const app = query.get('app')
  return (
    <NewestChange>
      <output>{address}</output>
      <Admins rows={ROWS} asked={what ? { what, id: query.get(what) ?? '' } : null} />
      <h2 id="apps">Apps</h2>
      <CodeApps key={app} titleId="apps" apps={APPS} asked={app} />
    </NewestChange>
  )
}

const link = (name: string) => screen.getByRole('link', { name })
/** Everything on the page that would put another question, or none, in place of the one that is on its way. */
const others = () => screen.getAllByRole('link', { name: /^(Reset code apps of|Remove|Cancel)/ })

async function send(form: string, button: string) {
  const place = within(screen.getByRole('form', { name: form }))
  fireEvent.change(place.getByLabelText('App code'), { target: { value: '123456' } })
  await act(async () => fireEvent.click(place.getByRole('button', { name: button })))
}

beforeEach(() => void render(<Team />))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

it('shows the set-up code of a reset, whatever is pressed while it is on its way', async () => {
  const answer = Promise.withResolvers<object>()
  actions.changeAdmin.mockReturnValue(answer.promise)
  fireEvent.click(link('Reset code apps of bob@example.test'))
  const asked = screen.getByRole('status').textContent
  await send('Reset code apps', 'Reset')

  expect(others().length).toBeGreaterThan(6)
  for (const one of others()) {
    expect(one).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(one)
    expect(screen.getByRole('status')).toHaveTextContent(asked ?? '')
  }
  expect(screen.getByRole('button', { name: 'Resetting' })).toBeInTheDocument()

  const done = { what: 'reset', id: 'bob', email: 'bob@example.test', setupCode: 'ACDEFGHJKMNP' }
  await act(async () => answer.resolve({ done }))
  expect(screen.getByText('ACDE FGHJ KMNP')).toBeInTheDocument()
  // Afterwards every press counts again.
  for (const one of others()) expect(one).not.toHaveAttribute('aria-disabled')
  fireEvent.click(link('Remove carol@example.test'))
  expect(screen.getByRole('form', { name: 'Remove admin' })).toBeInTheDocument()
})

it('says why a code app was not removed, whatever is pressed while that is on its way', async () => {
  const answer = Promise.withResolvers<object>()
  actions.removeOwnApp.mockReturnValue(answer.promise)
  fireEvent.click(link('Remove Phone'))
  await send('Remove code app', 'Remove')
  for (const name of ['Remove Tablet', 'Cancel', 'Remove bob@example.test']) fireEvent.click(link(name))
  await act(async () => answer.resolve({ faults: { appCode: 'Not right.' } }))
  expect(screen.getByText('Not right.')).toBeInTheDocument()
  fireEvent.click(link('Cancel'))
  expect(screen.queryByRole('form', { name: 'Remove code app' })).toBeNull()
})
