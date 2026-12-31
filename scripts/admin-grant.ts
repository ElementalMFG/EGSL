// Grants admin rights to an existing account: `npm run --silent admin:grant -- <email>`.
// Plain Node runs this file, so: erasable TypeScript only, relative `.ts` imports, no `server-only`.
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { parseEnv } from '../lib/env/schema.ts'
import type { Database } from '../types/database.ts'

type Deps = {
  rpc: (email: string) => Promise<{ error: { message: string } | null }>
  log: (line: string) => void
  logError: (line: string) => void
}

const emailArgs = z.tuple([z.email()])

/** Returns the exit code. The full address is never printed. */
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

  try {
    const { error } = await deps.rpc(email)
    if (error) {
      deps.logError(mask(error.message))
      return 1
    }
  } catch (reason) {
    deps.logError(mask(reason instanceof Error ? reason.message : String(reason)))
    return 1
  }

  deps.log(`Granted admin rights to ${masked}`)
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
