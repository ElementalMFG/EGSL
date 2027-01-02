// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { dropKept, forgetForms, keepTyped, putBack } from '@/lib/auth/keep-form'

// 006 T033: what was typed into a form when the session ended is there again after signing in, except passwords,
// codes and keys (spec, edge cases; research R14).

const NAME = 'a-form'
const FIELDS = ['email', 'about', 'size', 'news', 'password', 'code', 'hidden', 'file']

function formWith(values: { email?: string; about?: string } = {}) {
  document.body.innerHTML = `<form>
    <input name="email" type="email" value="${values.email ?? ''}">
    <textarea name="about">${values.about ?? ''}</textarea>
    <select name="size"><option>small</option><option>large</option></select>
    <input name="news" type="checkbox">
    <input name="password" type="text" autocomplete="new-password" value="">
    <input name="code" autocomplete="one-time-code" value="">
    <input name="hidden" type="hidden" value="from the page">
    <input name="file" type="file">
    <input name="other" value="">
  </form>`
  return document.querySelector('form')!
}
const field = (form: HTMLFormElement, name: string) => form.elements.namedItem(name) as HTMLInputElement
const everything = () => JSON.stringify(Object.entries(sessionStorage))

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.useRealTimers())

function typeAndKeep() {
  const form = formWith({ email: 'person@example.test', about: 'Two lines\nof text' })
  field(form, 'size').value = 'large'
  field(form, 'news').checked = true
  for (const name of ['password', 'code', 'hidden', 'other']) field(form, name).value = `secret ${name}`
  keepTyped(NAME, FIELDS, form)
}

describe('keeping what was typed', () => {
  it('puts it back into the same form', () => {
    typeAndKeep()
    const form = formWith()
    putBack(NAME, FIELDS, form)
    expect(field(form, 'email').value).toBe('person@example.test')
    expect(field(form, 'about').value).toBe('Two lines\nof text')
    expect(field(form, 'size').value).toBe('large')
    expect(field(form, 'news').checked).toBe(true)
  })

  it('never keeps passwords, codes, hidden fields or a field that was not named', () => {
    typeAndKeep()
    expect(everything()).not.toContain('secret')
    const form = formWith()
    putBack(NAME, FIELDS, form)
    for (const name of ['password', 'code', 'other']) expect(field(form, name).value).toBe('')
    expect(field(form, 'hidden').value).toBe('from the page')
  })

  it('does not show it in another form', () => {
    typeAndKeep()
    const form = formWith()
    putBack('another-form', FIELDS, form)
    expect(field(form, 'email').value).toBe('')
  })

  it('shows it only to the person who typed it, and drops it for anybody else', () => {
    const typed = formWith({ email: 'person@example.test' })
    const emailFor = (person?: string) => {
      const form = formWith()
      putBack(NAME, FIELDS, form, person)
      return field(form, 'email').value
    }
    keepTyped(NAME, FIELDS, typed, 'id-of-a')
    expect(emailFor('id-of-a')).toBe('person@example.test')
    expect(emailFor('id-of-b')).toBe('')
    expect(everything()).toBe('[]')
  })

  it('forgets every form at once, and nothing else', () => {
    typeAndKeep()
    keepTyped('another-form', FIELDS, formWith({ email: 'person@example.test' }))
    sessionStorage.setItem('of-somebody-else', 'stays')
    forgetForms()
    expect(everything()).toBe('[["of-somebody-else","stays"]]')
  })

  it('leaves alone what the server filled in, when nothing was kept', () => {
    const form = formWith({ email: 'from@example.test' })
    putBack(NAME, FIELDS, form)
    expect(field(form, 'email').value).toBe('from@example.test')
  })

  it('keeps it no longer than an hour, and not after the form was answered', () => {
    vi.useFakeTimers()
    typeAndKeep()
    vi.advanceTimersByTime(61 * 60_000)
    const form = formWith()
    putBack(NAME, FIELDS, form)
    expect(field(form, 'email').value).toBe('')
    expect(everything()).not.toContain('person@example.test')

    typeAndKeep()
    dropKept(NAME)
    expect(everything()).toBe('[]')
  })

  it('does without, when the browser keeps nothing or something else stands there', () => {
    typeAndKeep()
    for (const key of Object.keys(sessionStorage)) sessionStorage.setItem(key, '{"at":"x"')
    expect(() => putBack(NAME, FIELDS, formWith())).not.toThrow()
    const refuse = () => {
      throw new DOMException('no', 'SecurityError')
    }
    const spies = (['getItem', 'setItem', 'removeItem'] as const).map((name) =>
      vi.spyOn(Storage.prototype, name).mockImplementation(refuse),
    )
    expect(() => {
      typeAndKeep()
      putBack(NAME, FIELDS, formWith())
      dropKept(NAME)
      forgetForms()
    }).not.toThrow()
    for (const spy of spies) spy.mockRestore()
  })
})
