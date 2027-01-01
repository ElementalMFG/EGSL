import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// specs/006-auth-and-access T025: the way back when both apps are lost and there is no second admin (User Story
// 5, scenario 3). In the style of admin-grant.test.ts. That the database records the reset and tells every admin
// is tested in supabase/tests/database/090_admin_sessions.test.sql, and the whole way in
// e2e/accounts/admin-recovery.spec.ts.

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SCRIPT = new URL('../../scripts/admin-reset.ts', import.meta.url)
const COMMAND = 'npm run --silent admin:reset -- '

const EMAIL = 'owner@example.com'
const MASKED = 'o***@example.com'
const OTHER = 'second@example.com'
const CODE = 'ACDEFGHJKMNP'
const ID = '00000000-0000-4000-8000-000000000001'

type Answer<Data> = { data: Data | null; error: { message: string } | null }
type Deps = {
  /** The account with this confirmed address; null when there is none. */
  find: (email: string) => Promise<Answer<{ id: string }>>
  /** `reset_admin_apps()`: the new set-up code. */
  reset: (userId: string) => Promise<Answer<string>>
  log: (line: string) => void
  logError: (line: string) => void
}

const load = async () => (await import('@/scripts/admin-reset')).runAdminReset

const ok = <Data>(data: Data | null): Answer<Data> => ({ data, error: null })
const failed = (message: string) => ({ data: null, error: { message } })

async function run(argv: string[], given: Partial<Pick<Deps, 'find' | 'reset'>> = {}) {
  const runAdminReset = await load()
  const find = vi.fn(given.find ?? (async () => ok({ id: ID })))
  const reset = vi.fn(given.reset ?? (async () => ok(CODE)))
  const out: string[] = []
  const err: string[] = []
  const code = await runAdminReset(argv, {
    find,
    reset,
    log: (line) => out.push(line),
    logError: (line) => err.push(line),
  })
  return { code, find, reset, out: out.join('\n'), err: err.join('\n'), all: [...out, ...err].join('\n') }
}

const consoleMethods = ['log', 'info', 'warn', 'error', 'debug'] as const
beforeEach(() => {
  vi.resetModules()
  createClient.mockReset()
  // Output goes through the injected functions only; anything on the console would skip the masking.
  for (const method of consoleMethods) vi.spyOn(console, method).mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})
const expectSilentConsole = () => {
  for (const method of consoleMethods) expect(console[method]).not.toHaveBeenCalled()
}

describe('runAdminReset: one admin', () => {
  it('resets the apps of the account with this address and prints the code once, on a line of its own', async () => {
    const { code, find, reset, out, err, all } = await run([EMAIL])
    expect(code).toBe(0)
    expect(find.mock.calls).toEqual([[EMAIL]])
    expect(reset.mock.calls).toEqual([[ID]])
    expect(out.split('\n').filter((line) => line.includes(CODE))).toEqual([CODE])
    expect(out).toContain(MASKED)
    expect(out).toContain('one hour')
    expect(err).toBe('')
    expect(all).not.toContain(EMAIL)
    expectSilentConsole()
  })

  // Customer records hold addresses in lower case.
  it('finds an address typed in capitals', async () => {
    const { code, find, all } = await run(['Owner@Example.com'])
    expect(code).toBe(0)
    expect(find.mock.calls).toEqual([[EMAIL]])
    expect(all.toLowerCase()).not.toContain(EMAIL)
  })
})

describe('runAdminReset: nothing is reset', () => {
  it.each([
    ['no argument', []],
    ['two emails', [EMAIL, OTHER]],
    ['an email and a stray word', [EMAIL, 'extra']],
    ['an empty string', ['']],
    ['a word', ['not-an-email']],
    ['two addresses in one argument', [`${EMAIL},${OTHER}`]],
    ['a display name around the address', [`Owner <${EMAIL}>`]],
  ])('for %s, and it teaches the silent command', async (_label, argv) => {
    const { code, find, reset, out, err } = await run(argv)
    expect(code).toBe(1)
    expect(find).not.toHaveBeenCalled()
    expect(reset).not.toHaveBeenCalled()
    expect(out).toBe('')
    // Without `--silent`, npm prints the command it runs, with the full address.
    expect(err).toBe(`Usage: ${COMMAND}<email>`)
    expectSilentConsole()
  })

  it('for an address without an account', async () => {
    const { code, reset, out, err, all } = await run([EMAIL], { find: async () => ok<{ id: string }>(null) })
    expect(code).toBe(1)
    expect(reset).not.toHaveBeenCalled()
    expect(out).toBe('')
    expect(err).toContain(MASKED)
    expect(all).not.toContain(EMAIL)
  })
})

describe('runAdminReset: a fault', () => {
  const rejects = (reason: unknown) => () => Promise.reject(reason)

  it.each([
    ['finding the account is refused', { find: async () => failed(`bad (${EMAIL})`) }, `bad (${MASKED})`],
    ['finding the account breaks', { find: rejects(new Error(`lost ${EMAIL}`)) }, `lost ${MASKED}`],
    ['the person is no admin', { reset: async () => failed('this person is no admin') }, 'is no admin'],
    ['the reset breaks', { reset: rejects(new Error('fetch failed')) }, 'fetch failed'],
    ['the reason is no error', { reset: rejects(`refused: ${EMAIL.toUpperCase()}`) }, `refused: ${MASKED}`],
    ['the database gives no code', { reset: async () => ok<string>(null) }, ''],
  ])('exits 1 and says why, without the address, when %s', async (_label, given, words) => {
    const { code, out, err, all } = await run([EMAIL], given)
    expect(code).toBe(1)
    expect(out).toBe('')
    expect(err).not.toBe('')
    expect(err).toContain(words)
    expect(all.toLowerCase()).not.toContain(EMAIL)
    expectSilentConsole()
  })
})

describe('scripts/admin-reset.ts', () => {
  it('has no side effects on import', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', undefined)
    vi.stubEnv('SUPABASE_SECRET_KEY', undefined)
    const exitCode = process.exitCode
    await expect(load()).resolves.toBeTypeOf('function')
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(createClient).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(exitCode)
    expectSilentConsole()
  })

  it.each(['admin-reset.ts', 'admin-command.ts'])(
    '%s has no fs import, so it writes nothing to disk',
    (file) => {
      expect(readFileSync(new URL(file, SCRIPT), 'utf8')).not.toMatch(/['"](node:)?fs(\/promises)?['"]/)
    },
  )

  it('can be run by the command that the written procedure gives', () => {
    const { scripts } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
      scripts: Record<string, string>
    }
    expect(scripts['admin:reset']).toBe('node --env-file-if-exists=.env.local scripts/admin-reset.ts')
    const procedure = new URL('../../docs/runbooks/admin-lockout.md', import.meta.url)
    expect(existsSync(procedure), 'docs/runbooks/admin-lockout.md').toBe(true)
    expect(readFileSync(procedure, 'utf8')).toContain(COMMAND)
    for (const file of [procedure, SCRIPT]) {
      expect(readFileSync(file, 'utf8')).not.toContain('npm run admin:reset')
    }
  })
})

// The real entry point in plain Node, against a stand-in for the Supabase REST API.
describe('running the script directly', () => {
  type Seen = { method?: string; url: URL; key: unknown; body: string }

  /** Knows one customer, and answers a reset with `status` and `reply`. */
  async function withApi<T>(status: number, reply: unknown, act: (url: string) => Promise<T>) {
    const seen: Seen[] = []
    const server = createServer((request, response) => {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => {
        const url = new URL(request.url ?? '/', 'http://stand-in')
        seen.push({ method: request.method, url, key: request.headers.apikey, body })
        const isReset = url.pathname === '/rest/v1/rpc/reset_admin_apps'
        const row =
          url.search.includes(encodeURIComponent(EMAIL)) || url.search.includes(EMAIL) ? [{ id: ID }] : []
        // .single() asks for the row itself, everything else for a list.
        const single = String(request.headers.accept).includes('pgrst.object')
        response.writeHead(isReset ? status : 200, { 'content-type': 'application/json' })
        response.end(JSON.stringify(isReset ? reply : single ? row[0] : row))
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
      const { port } = server.address() as AddressInfo
      return { result: await act(`http://127.0.0.1:${port}`), seen }
    } finally {
      server.close()
    }
  }

  /** No `--env-file` and no inherited variables, so `.env.local` and the shell stay out. */
  function node(args: string[], env: Record<string, string>) {
    return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(process.execPath, args, {
        cwd: ROOT,
        env: { PATH: process.env.PATH ?? '', NODE_ENV: 'test', ...env },
        timeout: 4000,
      })
      let output = ''
      child.stdout.on('data', (chunk) => (output += chunk))
      child.stderr.on('data', (chunk) => (output += chunk))
      child.on('error', reject)
      child.on('close', (code) => resolve({ code, output }))
    })
  }
  const env = (url: string) => ({
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    SUPABASE_SECRET_KEY: 'server-fake',
    AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
    JOBS_SECRET: 'jobs-fake-'.repeat(4),
  })
  const script = fileURLToPath(SCRIPT)
  const resets = (seen: Seen[]) => seen.filter(({ url }) => url.pathname.includes('/rpc/'))

  it('finds the account, calls reset_admin_apps with the secret key and exits 0', async () => {
    const { result, seen } = await withApi(200, CODE, (url) => node([script, EMAIL], env(url)))
    expect(result.code, result.output).toBe(0)
    expect(result.output.split('\n')).toContain(CODE)
    expect(result.output).toContain(MASKED)
    expect(result.output).not.toContain(EMAIL)
    expect(seen.map(({ key }) => key)).toEqual(seen.map(() => 'server-fake'))
    expect(resets(seen)).toHaveLength(1)
    expect(resets(seen)[0]).toMatchObject({ method: 'POST' })
    expect(JSON.parse(resets(seen)[0]?.body ?? '')).toEqual({ p_user: ID })
  })

  it('exits 1 and prints the database message', async () => {
    const reply = { code: 'P0002', message: 'this person is no admin' }
    const { result } = await withApi(400, reply, (url) => node([script, EMAIL], env(url)))
    expect(result.code, result.output).toBe(1)
    expect(result.output).toContain('this person is no admin')
    expect(result.output).not.toContain(EMAIL)
  })

  it('exits 1 for an address nobody has, without a reset', async () => {
    const { result, seen } = await withApi(200, CODE, (url) => node([script, OTHER], env(url)))
    expect(result.code, result.output).toBe(1)
    expect(seen.length).toBeGreaterThan(0)
    expect(resets(seen)).toEqual([])
    expect(result.output).not.toContain(OTHER)
  })

  it('exits 1 and names the missing key, without calling the API', async () => {
    const { result, seen } = await withApi(200, CODE, (url) =>
      node([script, EMAIL], { ...env(url), SUPABASE_SECRET_KEY: '' }),
    )
    expect(result.code, result.output).toBe(1)
    expect(result.output).toContain('Invalid configuration: SUPABASE_SECRET_KEY')
    expect(seen).toHaveLength(0)
  })

  it('does nothing when another module imports it', async () => {
    const source = `await import(${JSON.stringify(SCRIPT.href)})`
    const result = await node(['--input-type=module', '-e', source], {})
    expect(result).toEqual({ code: 0, output: '' })
  })
})
