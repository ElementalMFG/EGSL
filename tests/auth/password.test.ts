import { readFileSync } from 'node:fs'
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { checkPassword } from '@/lib/auth/common-passwords'
import { checkPasswordShape, passwordAdvice, PASSWORD_MESSAGES } from '@/lib/auth/password'

// 006 T015 (FR-009, US3 scenario 2). Nothing here is anybody's password.

const EMAIL = 'jane.miller85@brightstage.example.test'
const bytes = (text: string) => new TextEncoder().encode(text).length

const GOOD = [
  'correct horse battery staple',
  'purple-ladder-seven-clouds',
  'Xk9#mQ2$vL8!',
  'tvbqhzrwnpkd',
  'my dog hates mondays',
  'dragon monkey sunset',
  'пурпурная лестница',
  '紫色的梯子和七朵云在天上飞',
]

describe('length', () => {
  it('asks for 12 characters, counted as people see most of them', () => {
    expect(checkPassword('tvbqhzrwnpk', EMAIL)).toBe('short')
    expect(checkPassword('tvbqhzrwnpkd', EMAIL)).toBeNull()
    // Six emoji are twelve UTF-16 units.
    expect(checkPassword('🎸🥁🎹🎺🎻🎤', EMAIL)).toBe('short')
    expect(checkPassword('', EMAIL)).toBe('short')
  })

  it('refuses exactly what is over 72 bytes, whatever the characters', async () => {
    await fc.assert(
      fc.property(fc.string({ unit: 'binary', minLength: 12, maxLength: 100 }), (password) => {
        expect(checkPassword(password, EMAIL) === 'long').toBe(bytes(password) > 72)
      }),
      { numRuns: 1000 },
    )
  })

  it('takes 72 bytes and refuses 73', () => {
    const text = 'correct horse battery staple under a purple ladder with seven clouds and more'
    expect(checkPassword(text.slice(0, 72), EMAIL)).toBeNull()
    expect(checkPassword(text.slice(0, 73), EMAIL)).toBe('long')
  })
})

describe('good passwords', () => {
  it.each(GOOD)('takes %s', (password) => {
    expect(checkPassword(password, EMAIL)).toBeNull()
  })

  it('takes nearly every random one', async () => {
    const unit = fc.constantFrom(...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')
    const sample = await fc.sample(fc.string({ unit, minLength: 14, maxLength: 14 }), {
      numRuns: 2000,
      seed: 6,
    })
    // fast-check likes repeated characters, so a few are weak for real.
    const refused = sample.filter((password) => checkPassword(password, EMAIL) !== null)
    expect(refused.length).toBeLessThan(sample.length / 20)
  })
})

describe('common passwords', () => {
  // These need no list, so the form can say it while the person types.
  it.each([
    'aaaaaaaaaaaa',
    'abababababab',
    'passwordpassword',
    'qwertyqwerty1',
    '123456789012',
    '987654321098',
    'abcdefghijkl',
    'qwertyuiop12',
    'QWERTYUIOP!!',
    'poiuytrewq12',
    'asdfghjkl123',
    '1qaz2wsx3edc',
    '1q2w3e4r5t6y',
    'qweasdzxc123',
    '!@#$%^&*()12',
    '1234567890qwerty',
  ])('refuses the pattern %s in the browser too', (password) => {
    expect(checkPasswordShape(password, EMAIL)).toBe('common')
    expect(checkPassword(password, EMAIL)).toBe('common')
  })

  it.each([
    'password2024!',
    'Password1234',
    '1234password',
    '!!!dragon!!!',
    'sunshine1111',
    'dragonnnnnnnn',
    'P@$$w0rd1234',
    'p4ssw0rd!2024',
    'password-password.1',
    'administrator',
    'Christopher1',
    'needforspeed',
    'needforspeed99',
  ])('refuses %s with the list of the server', (password) => {
    expect(checkPasswordShape(password, EMAIL)).toBeNull()
    expect(checkPassword(password, EMAIL)).toBe('common')
  })
})

describe('words with look-alikes, digits and rude words', () => {
  it.each(['$unshine2024', '5unsh1ne2024', 'dr@gon2024!!', 'trustno12345', '!!trustno1!!!!'])(
    'refuses %s',
    (password) => {
      expect(checkPassword(password, EMAIL)).toBe('common')
    },
  )

  // In parts, because this repository is public.
  it.each([
    ['fu', 'ckyou', '12345'],
    ['fu', 'ckyou', '2024!'],
    ['as', 'shole', '12345'],
    ['bi', 'tch', '1234567'],
    ['pu', 'ssy', '1234567'],
  ])('refuses the rude word %s-%s with %s', (...parts) => {
    expect(checkPassword(parts.join(''), EMAIL)).toBe('common')
  })

  it.each(['7391!love#4482$66', '839201 blue 7746'])(
    'takes %s, where the word is a small part',
    (password) => {
      expect(checkPassword(password, EMAIL)).toBeNull()
    },
  )
})

describe('passwords made from the address', () => {
  it.each([
    'jane.miller85@brightstage.example.test',
    'JaneMiller2024',
    'miller.jane.1985',
    'brightstage2024!',
    '12345678jane',
    'millermiller!',
    'miller85miller',
  ])('refuses %s', (password) => {
    expect(checkPasswordShape(password, EMAIL)).toBe('address')
    expect(checkPassword(password, EMAIL)).toBe('address')
  })

  it('takes a long one that only mentions the name', () => {
    expect(checkPassword('jane rides purple bicycles', EMAIL)).toBeNull()
  })

  it('takes a strong one in which a short name is a small part', () => {
    expect(checkPassword('Tim3!9#82$57&1x', 'tim@x.test')).toBeNull()
    expect(checkPassword('tim123456789', 'tim@x.test')).toBe('address')
  })

  it('ignores parts of one or two letters, and an address that is missing', () => {
    expect(checkPassword('tvbqhzrwnpkd', 'tv@qh.test')).toBeNull()
    expect(checkPassword('tvbqhzrwnpkd', '')).toBeNull()
  })
})

describe('the meter', () => {
  it('gives advice in words', () => {
    expect(passwordAdvice('', EMAIL)).toEqual({ level: 0, text: expect.stringContaining('12 characters') })
    expect(passwordAdvice('tvbqhzrwnpk', EMAIL)).toEqual({ level: 0, text: '1 more character needed.' })
    expect(passwordAdvice('tvbq', EMAIL).text).toBe('8 more characters needed.')
    expect(passwordAdvice('x'.repeat(73), EMAIL)).toEqual({ level: 0, text: PASSWORD_MESSAGES.long })
    expect(passwordAdvice('abababababab', EMAIL)).toEqual({ level: 0, text: PASSWORD_MESSAGES.common })
    expect(passwordAdvice('JaneMiller2024', EMAIL)).toEqual({ level: 0, text: PASSWORD_MESSAGES.address })
  })

  it('never promises more than the server keeps', () => {
    for (const password of ['tvbqhzrwnpkd', 'tvbqhzrwnpkdgmsf', 'correct horse battery staple']) {
      expect(passwordAdvice(password, EMAIL).text).toContain('The final check comes when you send it.')
    }
  })

  it('goes up with the length, never for kinds of characters', () => {
    expect(passwordAdvice('tvbqhzrwnpkd', EMAIL).level).toBe(1)
    expect(passwordAdvice('tvbqhzrwnpkdgmsf', EMAIL).level).toBe(2)
    expect(passwordAdvice('correct horse battery staple', EMAIL).level).toBe(3)
    expect(passwordAdvice('Xk9#mQ2$vL8!', EMAIL).level).toBe(1)
  })
})

describe('what reaches the browser', () => {
  const source = (name: string) => readFileSync(new URL(`../../lib/auth/${name}`, import.meta.url), 'utf8')

  it('keeps the list on the server', () => {
    expect(source('common-passwords.ts')).toMatch(/^import 'server-only'$/m)
    expect(source('password.ts')).not.toMatch(/common-passwords'|server-only'|node:/)
  })
})
