import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createSettingsServer } from '../../e2e/support/settings-server.mjs'

// specs/002-design-system-and-shell/research.md R11: the browser tests' stand-in for public_settings().

type Row = { key: string; value: unknown }

const seed = readFileSync(new URL('../../supabase/seed/10-settings.sql', import.meta.url), 'utf8')
/** The rows public_settings() returns from the seed: status 'set' and public. */
const seeded: Row[] = [
  ...seed.matchAll(/\(\s*'([\w.]+)',\s*to_jsonb\('((?:[^']|'')*)'::text\),\s*'set',\s*true,/g),
].map(([, key = '', value = '']) => ({ key, value: value.replaceAll("''", "'") }))

const server = createSettingsServer()
let origin = ''

const byKey = (rows: Row[]) => rows.toSorted((a, b) => a.key.localeCompare(b.key))

async function rows(): Promise<Row[]> {
  const response = await fetch(`${origin}/rest/v1/rpc/public_settings`, { method: 'POST', body: '{}' })
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('application/json')
  return (await response.json()) as Row[]
}

const put = (body: string) => fetch(`${origin}/__test/settings`, { method: 'PUT', body })
const reset = () => fetch(`${origin}/__test/reset`, { method: 'POST' })
const phone = { key: 'contact.phone', value: '+1 555 010 0100' }

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.close()
})

beforeEach(async () => {
  await reset()
})

describe('the stand-in settings server', () => {
  // Otherwise a row written in another form would be missing here and in the stand-in, unnoticed.
  it('reads every row of the seed', () => {
    const open = seed.match(/'todo_owner',\s*(?:true|false),/g) ?? []
    const hidden = seed.match(/\(\s*'[\w.]+',\s*to_jsonb\(\d+\),\s*'set',\s*false,/g) ?? []
    const rows = seed.match(/^ *\(/gm) ?? []
    expect(seeded.length + open.length + hidden.length).toBe(rows.length)
  })

  it('starts with the public set rows of the seed', async () => {
    expect(seeded.map((row) => row.key)).toContain('business.name')
    expect(byKey(await rows())).toEqual(byKey(seeded))
  })

  it('starts with no phone number', async () => {
    expect((await rows()).map((row) => row.key)).not.toContain(phone.key)
  })

  it('adds or changes a value on PUT', async () => {
    expect((await put(JSON.stringify({ [phone.key]: phone.value }))).status).toBe(204)
    expect(await rows()).toContainEqual(phone)

    await put(JSON.stringify({ 'business.name': 'Sample name' }))
    const names = (await rows()).filter((row) => row.key === 'business.name')
    expect(names).toEqual([{ key: 'business.name', value: 'Sample name' }])
  })

  it('removes a value on PUT null', async () => {
    await put(JSON.stringify({ 'social.facebook': null }))
    expect((await rows()).map((row) => row.key)).not.toContain('social.facebook')
  })

  it('goes back to the seed values on reset', async () => {
    await put(JSON.stringify({ [phone.key]: phone.value, 'business.name': null }))
    expect((await reset()).status).toBe(204)
    expect(byKey(await rows())).toEqual(byKey(seeded))
  })

  it.each(['not json', '[]', 'null'])('refuses the PUT body %s and keeps the values', async (body) => {
    expect((await put(body)).status).toBe(400)
    expect(byKey(await rows())).toEqual(byKey(seeded))
  })

  it('answers 404 to anything else', async () => {
    expect((await fetch(`${origin}/rest/v1/business_settings`)).status).toBe(404)
  })
})
