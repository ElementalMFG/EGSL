// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { Activity } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Reveal } from '@/components/effects/reveal'

// A list that rises the first time it is seen (T040; FR-024, contracts/design-tokens.md "Reveal, once"). The
// part only marks the list; how a marked list looks is in e2e/look-utilities.spec.ts.

const SCREEN = 800
let top = 0
let reduced = false
const watchers = new Set<FakeObserver>()

/** Reports where the list is, as a browser does: once when it starts to watch, and after scrolling. */
class FakeObserver {
  readonly targets = new Set<Element>()
  constructor(readonly callback: IntersectionObserverCallback) {
    watchers.add(this)
  }
  observe(target: Element) {
    this.targets.add(target)
    queueMicrotask(() => this.report())
  }
  unobserve(target: Element) {
    this.targets.delete(target)
  }
  disconnect() {
    this.targets.clear()
  }
  takeRecords() {
    return []
  }
  report() {
    const entries = [...this.targets].map((target) => {
      const boundingClientRect = target.getBoundingClientRect()
      const isIntersecting = boundingClientRect.top < SCREEN && boundingClientRect.bottom > 0
      return { target, isIntersecting, intersectionRatio: isIntersecting ? 1 : 0, boundingClientRect }
    })
    if (entries.length === 0) return
    this.callback(entries as unknown as IntersectionObserverEntry[], this as unknown as IntersectionObserver)
  }
}

/** Scrolls until the top of the list is this far below the top of the screen. */
const scrollTo = (place: number) =>
  act(async () => {
    top = place
    for (const watcher of watchers) watcher.report()
    window.dispatchEvent(new Event('scroll'))
  })

const LIST = (
  <Reveal as="ul">
    <li>First sample</li>
    <li>Second sample</li>
  </Reveal>
)
const show = () => act(async () => void render(LIST))
const mark = () => screen.getByRole('list').getAttribute('data-reveal')

beforeEach(() => {
  top = 0
  reduced = false
  watchers.clear()
  vi.stubGlobal('innerHeight', SCREEN)
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduce') ? reduced : query.includes('no-preference') ? !reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, top, 300, 200))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Reveal', () => {
  it('is a plain, unmarked list in the HTML of the server', () => {
    const html = renderToString(LIST)
    expect(html).toMatch(/^<ul/)
    expect(html).toContain('First sample')
    expect(html).not.toMatch(/data-reveal|hidden|opacity/)
  })

  it('waits while it is below the screen, and shows when it is first seen', async () => {
    top = SCREEN + 400
    await show()
    expect(mark()).toBe('waiting')
    await scrollTo(SCREEN - 300)
    expect(mark()).toBe('shown')
  })

  it.each([
    ['back below the screen', SCREEN + 400],
    ['past it', -900],
  ])('never hides again when the visitor scrolls %s', async (_where, place) => {
    top = SCREEN + 400
    await show()
    await scrollTo(200)
    await scrollTo(place)
    expect(mark()).toBe('shown')
    await scrollTo(200)
    expect(mark()).toBe('shown')
  })

  it.each([
    ['on the screen', 200],
    ['above it, as after going back', -900],
  ])('is never hidden when it starts %s', async (_where, place) => {
    top = place
    await show()
    expect(mark()).not.toBe('waiting')
    await scrollTo(SCREEN + 400)
    expect(mark()).not.toBe('waiting')
  })

  // Next.js keeps a page that was left in a hidden <Activity>, and shows it again from its top.
  describe('on a page that is left and opened again', () => {
    const at = (mode: 'visible' | 'hidden') => <Activity mode={mode}>{LIST}</Activity>
    const open = async (place: number) => {
      top = place
      const page = await act(async () => render(at('visible')))
      return async () => {
        await act(async () => page.rerender(at('hidden')))
        top = SCREEN + 400
        await act(async () => page.rerender(at('visible')))
      }
    }

    it('is not hidden when it was seen by scrolling', async () => {
      const leaveAndReturn = await open(SCREEN + 400)
      await scrollTo(200)
      expect(mark()).toBe('shown')
      // With or without a mark: what matters is that nothing hides it. That nothing moves is in e2e/home.spec.ts.
      await leaveAndReturn()
      expect(mark()).not.toBe('waiting')
      await scrollTo(200)
      expect(mark()).not.toBe('waiting')
    })

    it('is not hidden when it was on the screen from the start', async () => {
      const leaveAndReturn = await open(200)
      expect(mark()).toBeNull()
      await leaveAndReturn()
      expect(mark()).toBeNull()
    })

    it('still waits when it has not been seen', async () => {
      const leaveAndReturn = await open(SCREEN + 400)
      await leaveAndReturn()
      expect(mark()).toBe('waiting')
      await scrollTo(200)
      expect(mark()).toBe('shown')
    })
  })

  it('marks nothing under reduced motion', async () => {
    reduced = true
    top = SCREEN + 400
    await show()
    expect(mark()).toBeNull()
    await scrollTo(200)
    expect(mark()).toBeNull()
  })
})
