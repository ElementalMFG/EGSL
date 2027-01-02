import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// specs/001-data-foundation: tasks.md T012 and T013, research.md (admin bootstrap),
// contracts/db-functions.md (`grant_admin`).

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn() }))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SCRIPT = new URL('../../scripts/admin-grant.ts', import.meta.url)

const EMAIL = 'owner@example.com'
const MASKED = 'o***@example.com'
const OTHER = 'second@example.com'
const CODE = 'ACDEFGHJKMNP'
const ID = '00000000-0000-0000-0000-000000000001'

type RpcResult = {
  data: { user_id: string; setup_code: string | null }[] | null
  error: { message: string } | null
}
const granted = (setup_code: string | null): RpcResult => ({
  data: [{ user_id: ID, setup_code }],
  error: null,
})

const load = async () => (await import('@/scripts/admin-grant')).runAdminGrant

async function run(
  argv: string[],
  rpcImpl: (email: string) => Promise<RpcResult> = async () => granted(CODE),
) {
  const runAdminGrant = await load()
  const rpc = vi.fn(rpcImpl)
  const out: string[] = []
  const err: string[] = []
  const code = await runAdminGrant(argv, {
    rpc,
    log: (line) => out.push(line),
    logError: (line) => err.push(line),
  })
  return { code, rpc, out: out.join('\n'), err: err.join('\n'), all: [...out, ...err].join('\n') }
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

describe('runAdminGrant: one email', () => {
  it('calls rpc once with the email and returns 0', async () => {
    const { code, rpc } = await run([EMAIL])
    expect(code).toBe(0)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc).toHaveBeenCalledWith(EMAIL)
  })

  it('reports the masked address, never the full one', async () => {
    const { out, err, all } = await run([EMAIL])
    expect(out).toContain(MASKED)
    expect(all).not.toContain(EMAIL)
    expect(err).toBe('')
    expectSilentConsole()
  })
})

describe('runAdminGrant: the set-up code', () => {
  it('prints it once, on a line of its own', async () => {
    const { out, err } = await run([EMAIL])
    expect(out.split('\n').filter((line) => line.includes(CODE))).toEqual([CODE])
    expect(err).toBe('')
  })

  it('says so when a finished admin gets none', async () => {
    const { code, out, err, all } = await run([EMAIL], async () => granted(null))
    expect(code).toBe(0)
    expect(out).toContain(`${MASKED} is an admin already`)
    expect(out).not.toContain('Granted')
    expect(out).not.toContain('null')
    expect(err).toBe('')
    expect(all).not.toContain(EMAIL)
  })

  it.each([
    ['no row', []],
    ['nothing', null],
  ])('returns 1 when the database answers with %s', async (_label, data) => {
    const { code, out, err } = await run([EMAIL], async () => ({ data, error: null }))
    expect(code).toBe(1)
    expect(out).toBe('')
    expect(err).not.toBe('')
  })
})

describe('runAdminGrant: bad arguments', () => {
  it.each([
    ['no argument', []],
    ['two emails', [EMAIL, OTHER]],
    ['an email and a stray word', [EMAIL, 'extra']],
    ['an empty string', ['']],
    ['a word', ['not-an-email']],
    ['no domain', ['owner@']],
    ['no local part', ['@example.com']],
    ['two addresses in one argument', [`${EMAIL},${OTHER}`]],
    ['a display name around the address', [`Owner <${EMAIL}>`]],
  ])('returns 1 without calling rpc for %s', async (_label, argv) => {
    const { code, rpc, out, err, all } = await run(argv)
    expect(code).toBe(1)
    expect(rpc).not.toHaveBeenCalled()
    expect(err).not.toBe('')
    expect(out).toBe('')
    expect(all).not.toContain(EMAIL)
    expect(all).not.toContain(OTHER)
    expectSilentConsole()
  })
})

// Without `--silent`, npm prints the command it runs, with the full address.
describe('the command it teaches', () => {
  it('prints the silent command as usage', async () => {
    const { err } = await run([])
    expect(err).toBe('Usage: npm run --silent admin:grant -- <email>')
  })

  it('never shows the command without --silent', () => {
    expect(readFileSync(SCRIPT, 'utf8')).not.toContain('npm run admin:grant')
  })
})

describe('runAdminGrant: rpc returns an error', () => {
  const failWith = (message: string) => async () => ({ data: null, error: { message } })

  it('returns 1 and prints the message', async () => {
    const { code, rpc, out, err, all } = await run([EMAIL], failWith('no auth user with that email'))
    expect(code).toBe(1)
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(err).toContain('no auth user with that email')
    expect(out).toBe('')
    expect(all).not.toContain(EMAIL)
    expectSilentConsole()
  })

  it('masks every copy of the address inside the message', async () => {
    const { code, err, all } = await run([EMAIL], failWith(`bad row (${EMAIL}): ${EMAIL} exists`))
    expect(code).toBe(1)
    expect(all).not.toContain(EMAIL)
    expect(err).toContain(`bad row (${MASKED}): ${MASKED} exists`)
  })

  it('masks the address when the message has it in another case', async () => {
    const { code, all } = await run(['Owner@Example.com'], failWith(`Key (email)=(${EMAIL}) exists`))
    expect(code).toBe(1)
    expect(all.toLowerCase()).not.toContain(EMAIL)
    expect(all).toContain('Key (email)=(')
  })

  // The terminal can have an older Node.js than the project, without RegExp.escape().
  it('masks and keeps the message in Node 22 too', async () => {
    const own = Object.getOwnPropertyDescriptor(RegExp, 'escape')
    Reflect.deleteProperty(RegExp, 'escape')
    try {
      const { all } = await run(['own.er+tag@example.com'], failWith('cannot grant OWN.er+tag@example.com'))
      expect(all).toBe(`cannot grant ${MASKED}`)
    } finally {
      if (own) Object.defineProperty(RegExp, 'escape', own)
    }
  })

  it('masks an address that holds pattern characters', async () => {
    const address = 'own.er+tag@example.com'
    const { code, all } = await run([address], failWith(`cannot grant ${address}`))
    expect(code).toBe(1)
    expect(all).not.toContain(address)
    expect(all).toContain(`cannot grant ${MASKED}`)
  })
})

describe('runAdminGrant: rpc rejects', () => {
  it('returns 1 and prints the message with the address masked', async () => {
    const { code, out, err, all } = await run([EMAIL], async () => {
      throw new Error(`fetch failed for ${EMAIL}`)
    })
    expect(code).toBe(1)
    expect(err).toContain(`fetch failed for ${MASKED}`)
    expect(out).toBe('')
    expect(all).not.toContain(EMAIL)
    expectSilentConsole()
  })

  it('returns 1 without leaking the address when the reason is not an Error', async () => {
    const { code, err, all } = await run([EMAIL], () => Promise.reject(`refused: ${EMAIL}`))
    expect(code).toBe(1)
    expect(err).not.toBe('')
    expect(all).not.toContain(EMAIL)
    expectSilentConsole()
  })
})

describe('scripts/admin-grant.ts', () => {
  it('has no side effects on import', async () => {
    for (const key of [
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
      'NEXT_PUBLIC_SITE_URL',
      'SUPABASE_SECRET_KEY',
    ]) {
      vi.stubEnv(key, undefined)
    }
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const exitCode = process.exitCode

    await expect(load()).resolves.toBeTypeOf('function')
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(createClient).not.toHaveBeenCalled()
    expect(exit).not.toHaveBeenCalled()
    expect(process.exitCode).toBe(exitCode)
    expectSilentConsole()
  })

  it('has no fs import, so it cannot write the email to disk', () => {
    expect(readFileSync(SCRIPT, 'utf8')).not.toMatch(/['"](node:)?fs(\/promises)?['"]/)
  })
})

// The real entry point in plain Node, against a stand-in for the Supabase REST API.
describe('running the script directly', () => {
  type Seen = { method?: string; url?: string; headers: IncomingHttpHeaders; body: string }

  async function withApi<T>(status: number, reply: unknown, act: (url: string) => Promise<T>) {
    const seen: Seen[] = []
    const server = createServer((request, response) => {
      let body = ''
      request.on('data', (chunk) => (body += chunk))
      request.on('end', () => {
        seen.push({ method: request.method, url: request.url, headers: request.headers, body })
        response.writeHead(status, { 'content-type': 'application/json' })
        response.end(JSON.stringify(reply))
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

  it('calls grant_admin with the secret key and exits 0', async () => {
    const { result, seen } = await withApi(200, [{ user_id: ID, setup_code: CODE }], (url) =>
      node([script, EMAIL], env(url)),
    )
    expect(result.code, result.output).toBe(0)
    expect(result.output).toContain(MASKED)
    expect(result.output.split('\n')).toContain(CODE)
    expect(result.output).not.toContain(EMAIL)
    expect(seen).toHaveLength(1)
    expect(seen[0]).toMatchObject({ method: 'POST', url: '/rest/v1/rpc/grant_admin' })
    expect(seen[0]?.headers.apikey).toBe('server-fake')
    expect(JSON.parse(seen[0]?.body ?? '')).toEqual({ user_email: EMAIL })
  })

  it('exits 1 and prints the database message', async () => {
    const reply = { code: 'P0001', message: 'no auth user with that email' }
    const { result } = await withApi(400, reply, (url) => node([script, EMAIL], env(url)))
    expect(result.code, result.output).toBe(1)
    expect(result.output).toContain('no auth user with that email')
    expect(result.output).not.toContain(EMAIL)
  })

  it('exits 1 and names the missing key, without calling the API', async () => {
    const { result, seen } = await withApi(200, null, (url) =>
      node([script, EMAIL], { ...env(url), SUPABASE_SECRET_KEY: '' }),
    )
    expect(result.code, result.output).toBe(1)
    expect(result.output).toContain('Invalid configuration: SUPABASE_SECRET_KEY')
    expect(result.output).not.toContain(EMAIL)
    expect(seen).toHaveLength(0)
  })

  it('does nothing when another module imports it', async () => {
    const source = `await import(${JSON.stringify(SCRIPT.href)})`
    const result = await node(['--input-type=module', '-e', source], {})
    expect(result).toEqual({ code: 0, output: '' })
  })
})
