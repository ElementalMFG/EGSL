// Grants admin rights to an existing account: `npm run --silent admin:grant -- <email>`. Prints the set-up
// code once; it is stored nowhere, and running this again gives a new one until the set-up is finished.
// Plain Node runs this file, so: erasable TypeScript only, relative `.ts` imports, no `server-only`.
import { type Output, printSetupCode, runForEmail, secretKeyClient, terminal } from './admin-command.ts'

type Deps = Output & {
  rpc: (email: string) => PromiseLike<{
    // No code for an admin who has finished the set-up. The generated types cannot say that it may be null.
    data: { user_id: string; setup_code: string | null }[] | null
    error: { message: string } | null
  }>
}

/** Returns the exit code. The full address is never printed, and the set-up code stands on a line of its own. */
export const runAdminGrant = (argv: string[], deps: Deps): Promise<number> =>
  runForEmail('admin:grant', argv, deps, async (email, masked) => {
    const { data, error } = await deps.rpc(email)
    if (error) throw new Error(error.message)
    const granted = data?.[0]
    if (!granted) throw new Error('The database gave no answer')
    if (granted.setup_code === null) {
      deps.log(`${masked} is an admin already and has finished the set-up: nothing was changed`)
      return
    }
    deps.log(`Granted admin rights to ${masked}`)
    printSetupCode(deps, granted.setup_code)
  })

if (import.meta.main) {
  process.exitCode = await runAdminGrant(process.argv.slice(2), {
    ...terminal,
    rpc: async (email) => secretKeyClient(terminal).rpc('grant_admin', { user_email: email }),
  })
}
