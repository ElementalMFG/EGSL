// What admin-grant.ts and admin-reset.ts share. Plain Node runs it, so: erasable TypeScript only, relative
// `.ts` imports, no `server-only`.
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { parseEnv } from '../lib/env/schema.ts'
import type { Database } from '../types/database.ts'

export type Output = { log: (line: string) => void; logError: (line: string) => void }

const emailArgs = z.tuple([z.email()])

/**
 * Runs `act` for the one address in `argv` and returns the exit code. What `act` throws is printed with the
 * address masked; `act` itself prints only the masked one.
 */
export async function runForEmail(
  command: string,
  argv: string[],
  { logError }: Output,
  act: (email: string, masked: string) => Promise<void>,
): Promise<number> {
  const args = emailArgs.safeParse(argv)
  if (!args.success) {
    // Without `--silent`, npm prints the command it runs, with the full address.
    logError(`Usage: npm run --silent ${command} -- <email>`)
    return 1
  }

  const [email] = args.data
  const masked = `${email.charAt(0)}***${email.slice(email.indexOf('@'))}`
  try {
    await act(email, masked)
    return 0
  } catch (reason) {
    const text = reason instanceof Error ? reason.message : String(reason)
    // Database messages can repeat the address, in any letter case. Not with RegExp.escape(): a terminal can have an
    // older Node.js, where its fault would take the place of the message.
    const plain = email.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
    logError(text.replace(new RegExp(plain, 'gi'), () => masked))
    return 1
  }
}

/** The code stands on a line of its own, easy to read out. It is stored nowhere. */
export function printSetupCode({ log }: Output, code: string) {
  log('Set-up code, valid for one hour and shown only now:')
  log(code)
}

/** The host alone: the rest of the address can hold more than a terminal should show. */
function databaseName(url: string): string {
  const { hostname } = new URL(url)
  return ['localhost', '127.0.0.1'].includes(hostname) ? 'this computer' : hostname
}

/**
 * `lib/supabase/admin.ts` is `server-only`, so the secret-key client is made here. Make one for each command:
 * it says which database the settings name, before anything can be changed there.
 */
export function secretKeyClient({ log }: Output) {
  const env = parseEnv(process.env)
  log(`Database: ${databaseName(env.NEXT_PUBLIC_SUPABASE_URL)}`)
  return createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

export const terminal: Output = {
  log: (line) => console.log(line),
  logError: (line) => console.error(line),
}
