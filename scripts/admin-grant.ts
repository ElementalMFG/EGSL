// Grants admin rights to an existing account: `npm run --silent admin:grant -- <email>`. Prints the set-up
// code once; it is stored nowhere, and running this again gives a new one until the set-up is finished.
// Plain Node runs this file, so: erasable TypeScript only, relative `.ts` imports, no `server-only`.
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { parseEnv } from '../lib/env/schema.ts'
import type { Database } from '../types/database.ts'

type Deps = {
  rpc: (email: string) => Promise<{
    // No code for an admin who has finished the set-up. The generated types cannot say that it may be null.
    data: { user_id: string; setup_code: string | null }[] | null
    error: { message: string } | null
  }>
  log: (line: string) => void
  logError: (line: string) => void
}

const emailArgs = z.tuple([z.email()])

/** Returns the exit code. The full address is never printed, and the set-up code stands on a line of its own. */
export async function runAdminGrant(argv: string[], deps: Deps): Promise<number> {
  const args = emailArgs.safeParse(argv)
  if (!args.success) {
    deps.logError('Usage: npm run --silent admin:grant -- <email>')
    return 1
  }

  const [email] = args.data
  const masked = `${email.charAt(0)}***${email.slice(email.indexOf('@'))}`
  // Database messages can repeat the address, in any letter case.
  const mask = (text: string) => text.replace(new RegExp(RegExp.escape(email), 'gi'), () => masked)

  let granted
  try {
    const { data, error } = await deps.rpc(email)
    if (error) {
      deps.logError(mask(error.message))
      return 1
    }
    granted = data?.[0]
  } catch (reason) {
    deps.logError(mask(reason instanceof Error ? reason.message : String(reason)))
    return 1
  }

  if (!granted) {
    deps.logError('The database gave no answer')
    return 1
  }
  if (granted.setup_code === null) {
    deps.log(`${masked} is an admin already and has finished the set-up: nothing was changed`)
    return 0
  }
  deps.log(`Granted admin rights to ${masked}`)
  deps.log('Set-up code, valid for one hour and shown only now:')
  deps.log(granted.setup_code)
  return 0
}

if (import.meta.main) {
  process.exitCode = await runAdminGrant(process.argv.slice(2), {
    // `lib/supabase/admin.ts` is `server-only`, so the secret-key client is made here.
    rpc: async (email) => {
      const env = parseEnv(process.env)
      const supabase = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      })
      return supabase.rpc('grant_admin', { user_email: email })
    },
    log: (line) => console.log(line),
    logError: (line) => console.error(line),
  })
}
