import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

// 006 T003: the settings of the local sign-in service that the flows and the rules of the spec rest on.

const path = fileURLToPath(new URL('../../supabase/config.jsonc', import.meta.url))
// TypeScript reads JSON with comments and trailing commas, so no package is needed for it.
const { config, error } = ts.parseConfigFileTextToJson(path, readFileSync(path, 'utf8'))
const { auth } = config

describe('supabase/config.jsonc', () => {
  it('can be read', () => {
    expect(error).toBeUndefined()
  })

  it('signs nobody in before the address is confirmed', () => {
    expect(auth.email).toMatchObject({ enabled: true, enable_confirmations: true })
    expect(auth.enable_anonymous_sign_ins).toBe(false)
  })

  it('sends codes of eight digits that last one hour', () => {
    expect(auth.email).toMatchObject({ otp_length: 8, otp_expiry: 3600 })
  })

  it('changes an address once the new one is confirmed, also for a person who lost the old mailbox', () => {
    expect(auth.email.double_confirm_changes).toBe(false)
  })

  it('wants 12 characters, and the current password for a new one', () => {
    expect(auth.minimum_password_length).toBe(12)
    expect(auth.email.require_current_password).toBe(true)
  })

  it('lets an app give the second factor', () => {
    expect(auth.mfa.totp).toEqual({ enroll_enabled: true, verify_enabled: true })
    expect(auth.mfa.phone).toMatchObject({ enroll_enabled: false, verify_enabled: false })
  })

  it('returns only to this site and to the one of the account flows', () => {
    expect(auth.site_url).toBe('http://localhost:3000')
    expect(auth.additional_redirect_urls).toEqual(['http://localhost:3000/**', 'http://localhost:3110/**'])
  })

  it('asks every direct call for a robot check', () => {
    // Cloudflare's published test secret that refuses every token: with the one that accepts every token, a
    // made-up token would let a direct call in.
    expect(auth.captcha).toEqual({
      enabled: true,
      provider: 'turnstile',
      secret: '2x0000000000000000000000000000000AA',
    })
  })

  it('never lets the service send an email itself', () => {
    expect(auth.hook.send_email).toEqual({
      enabled: true,
      uri: 'pg-functions://postgres/public/auth_sends_nothing',
    })
  })

  it('takes the Microsoft provider from the environment', () => {
    expect(auth.external.azure).toMatchObject({
      enabled: true,
      client_id: 'env(SUPABASE_AUTH_EXTERNAL_AZURE_CLIENT_ID)',
      secret: 'env(SUPABASE_AUTH_EXTERNAL_AZURE_SECRET)',
      url: 'env(SUPABASE_AUTH_EXTERNAL_AZURE_URL)',
    })
  })
})
