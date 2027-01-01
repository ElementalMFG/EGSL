// The way back for an admin who lost both code apps: `npm run --silent admin:reset -- <email>`. Ends all of
// their sessions, removes their apps and prints a new set-up code once. The database records it and tells every
// admin. The written procedure is docs/runbooks/admin-lockout.md.
// Plain Node runs this file, so: erasable TypeScript only, relative `.ts` imports, no `server-only`.
import { type Output, printSetupCode, runForEmail, secretKeyClient, terminal } from './admin-command.ts'

type Answer<Data> = PromiseLike<{ data: Data | null; error: { message: string } | null }>
type Deps = Output & {
  /** The account with this confirmed address; null when there is none. */
  find: (email: string) => Answer<{ id: string }>
  /** Returns the new set-up code. */
  reset: (userId: string) => Answer<string>
}

/** Returns the exit code. The full address is never printed, and the set-up code stands on a line of its own. */
export const runAdminReset = (argv: string[], deps: Deps): Promise<number> =>
  runForEmail('admin:reset', argv, deps, async (email, masked) => {
    // Customer records hold addresses in lower case.
    const found = await deps.find(email.toLowerCase())
    if (found.error) throw new Error(found.error.message)
    if (!found.data) throw new Error(`There is no confirmed account for ${masked}: nothing was changed`)

    const { data: code, error } = await deps.reset(found.data.id)
    if (error) throw new Error(error.message)
    if (!code) throw new Error('The database gave no set-up code')
    deps.log(`Reset the code apps of ${masked} and signed them out everywhere`)
    printSetupCode(deps, code)
  })

if (import.meta.main) {
  // Made at the first question, so that a wrongly typed command says only how to type it.
  let client: ReturnType<typeof secretKeyClient> | undefined
  const database = () => (client ??= secretKeyClient(terminal))
  process.exitCode = await runAdminReset(process.argv.slice(2), {
    ...terminal,
    find: async (email) => database().from('customers').select('id').eq('email', email).maybeSingle(),
    reset: async (userId) => database().rpc('reset_admin_apps', { p_user: userId }),
  })
}
