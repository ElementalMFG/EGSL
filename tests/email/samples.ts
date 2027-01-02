import type { EmailKind, EmailProps, Sender } from '@/emails'

// Every email in each of its forms, with invented people. Also for looking at them as pictures.

export const CODE = '12345678'
const LINK = `https://site.example.test/auth/confirm?token=${'0a1b2c3d'.repeat(7)}&kind=sign_in&next=%2Fcustomer`

export const sender: Sender = {
  name: 'E.G. Sound & Lighting',
  phone: '+1 (555) 010-0100',
  email: 'hello@example.test',
  siteUrl: 'https://site.example.test',
}

const code = { code: CODE, link: LINK }
const change = { about: 'second@example.test', self: false, by: 'first@example.test' }
const own = { about: 'first@example.test', self: true, by: 'second@example.test' }

export const SAMPLES: { [Kind in EmailKind]: Record<string, EmailProps[Kind]> } = {
  sign_in: { '': code },
  sign_up: { '': code },
  account_exists: { '': code },
  reset: { '': code },
  new_address: {
    '': { link: `https://site.example.test/auth/confirm?token=${'Zz9_-'.repeat(60)}&kind=new_address` },
  },
  password_changed: {
    '': { signOutLink: `https://site.example.test/auth/signed-out-everywhere?token=${'Zz9_-'.repeat(40)}` },
  },
  provider_added: { '': { provider: 'Google' } },
  email_changed: { '': {} },
  new_device: {
    '': {
      when: 'January 1, 2027 at 2:05 PM UTC',
      device: 'Firefox on Windows',
      signOutLink: `https://site.example.test/auth/signed-out-everywhere?token=${'Zz9_-'.repeat(40)}`,
    },
    'without-details': { when: null, device: null, signOutLink: 'https://site.example.test/auth/x?token=x' },
  },
  welcome: { '': {} },
  pause_notice: {
    password: { of: 'password' },
    'app-code': { of: 'app_code', about: 'second@example.test', self: false },
    'app-code-self': { of: 'app_code', about: 'first@example.test', self: true },
  },
  admin_added: { '': change, self: own },
  admin_removed: { '': { ...change, by: 'the command on the server' }, self: own },
  admin_reset: { '': change, self: own },
  admin_app_changed: {
    added: { ...change, change: 'added' },
    removed: { ...own, change: 'removed' },
    finished: { ...change, change: 'finished' },
    unknown: { ...change, change: null },
  },
  setup_code_dead: { '': change, self: own },
  email_allowance: { '': {} },
  provider_key_ends: {
    '': { provider: 'Google', date: 'June 1, 2027', ended: false },
    ended: { provider: 'Microsoft', date: 'December 20, 2026', ended: true },
  },
}

export const CASES = Object.entries(SAMPLES).flatMap(([kind, forms]) =>
  Object.entries(forms).map(
    ([form, props]) => [[kind, form].filter(Boolean).join('-'), kind, props] as [string, EmailKind, never],
  ),
)
