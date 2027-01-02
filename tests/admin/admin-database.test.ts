import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// 006 T030: both admin commands change whichever database the settings name, so they say which one first.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const EMAIL = 'owner@example.com'
const CODE = 'ACDEFGHJKMNP'
const ID = '00000000-0000-4000-8000-000000000001'

/** Runs the script in plain Node, without `.env.local` and the variables of the shell. */
function start(script: string, url: string, args = [EMAIL]) {
  const child = spawn(process.execPath, [`${ROOT}scripts/${script}.ts`, ...args], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH ?? '',
      NODE_ENV: 'test',
      NEXT_PUBLIC_SUPABASE_URL: url,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-fake',
      NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
      SUPABASE_SECRET_KEY: 'server-fake',
      AUTH_HASH_KEY: 'hash-fake-'.repeat(4),
      JOBS_SECRET: 'jobs-fake-'.repeat(4),
    },
    timeout: 4000,
  })
  let output = ''
  const firstLine = new Promise<void>((resolve) => {
    const add = (chunk: Buffer) => {
      output += chunk.toString()
      if (output.includes('\n')) resolve()
    }
    child.stdout.on('data', add)
    child.stderr.on('data', add)
  })
  const ended = new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, output }))
  })
  return { firstLine, ended, stop: () => child.kill() }
}

describe.each([
  ['admin-grant', [{ user_id: ID, setup_code: CODE }]],
  ['admin-reset', CODE],
])('%s says which database it changes', (script, reply) => {
  it.each(['127.0.0.1', 'localhost'])('this computer, before it asks anything of %s', async (host) => {
    let said: Promise<void> | undefined
    // Answers only once the command has printed a line; a command that asks first runs into its time limit.
    const server = createServer(async (request, response) => {
      await said
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(JSON.stringify(request.url?.includes('/rpc/') ? reply : [{ id: ID }]))
    })
    await new Promise<void>((resolve) => server.listen(0, host, resolve))
    try {
      const run = start(script, `http://${host}:${(server.address() as AddressInfo).port}`)
      said = run.firstLine
      const { code, output } = await run.ended
      expect(code, output).toBe(0)
      expect(output.split('\n')[0]).toBe('Database: this computer')
      // Once, although admin:reset asks twice.
      expect(output.match(/Database:/g)).toHaveLength(1)
    } finally {
      server.closeAllConnections()
      server.close()
    }
  })

  it('another one by its host name alone', async () => {
    // Nobody has a name that ends in .invalid, so nothing is reached.
    const run = start(script, 'https://db.example.invalid:8443/a-path?key=hidden')
    await run.firstLine
    // Reading is tried again for seconds, and how that ends is not asked here.
    run.stop()
    const { output } = await run.ended
    expect(output.split('\n')[0]).toBe('Database: db.example.invalid')
    expect(output).not.toMatch(/hidden|a-path|8443|server-fake/)
  })

  it('nothing when the command was typed wrongly', async () => {
    const { code, output } = await start(script, 'http://127.0.0.1:1', []).ended
    expect(code).toBe(1)
    expect(output).toMatch(/^Usage: /)
  })
})
