import { inspect } from 'node:util'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { localStack } from '../../e2e/accounts/support/stack'

// The account flows make and delete people with the secret key, so they must never reach another stack.

const local = {
  API_URL: 'http://127.0.0.1:54321',
  PUBLISHABLE_KEY: 'publishable-fake',
  SECRET_KEY: 'server-fake',
  MAILPIT_URL: 'http://localhost:54324',
}
/** The answer a Playwright worker inherits. */
const inherit = (stack: object) => vi.stubEnv('ACCOUNTS_STACK', JSON.stringify(stack))

afterEach(() => vi.unstubAllEnvs())

describe('localStack', () => {
  it('accepts a stack on this computer', () => {
    inherit(local)
    expect(localStack()).toEqual(local)
  })

  it.each([
    ['API_URL', 'https://project.example.com'],
    ['API_URL', 'http://127.0.0.1.example.com'],
    ['API_URL', 'http://localhost@example.com'],
    ['MAILPIT_URL', 'http://mail.example.com'],
  ])('refuses %s %s without printing it', (key, value) => {
    inherit({ ...local, [key]: value })
    let error: unknown
    try {
      localStack()
    } catch (caught) {
      error = caught
    }
    expect(error).toEqual(
      new Error(`The account flows run only against this computer: ${key} leads elsewhere`),
    )
    expect(inspect(error, { depth: 10 })).not.toMatch(/example\.com|server-fake/)
  })
})
