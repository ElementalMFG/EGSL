import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

/** Where the service finds the stand-in provider: the port of SUPABASE_AUTH_EXTERNAL_AZURE_URL in .env.example. */
export const PROVIDER_PORT = 3198
export const SITE_PORT = 3110
export const SITE_URL = `http://localhost:${SITE_PORT}`
/** Every visitor of the flows comes from here. The addresses lead nowhere (RFC 2544). */
export const TEST_NETWORK = '198.18.0.0/15'
/** What the clock sends to the site of the flows. */
export const JOBS_SECRET = 'accounts-jobs-'.repeat(3)

const stackSchema = z.object({
  API_URL: z.url(),
  PUBLISHABLE_KEY: z.string().min(1),
  SECRET_KEY: z.string().min(1),
  MAILPIT_URL: z.url(),
})
export type Stack = z.infer<typeof stackSchema>

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
const HANDED_ON = 'ACCOUNTS_STACK'

function ask(): Stack {
  const { stdout } = spawnSync(
    fileURLToPath(new URL('../../../node_modules/.bin/supabase', import.meta.url)),
    ['--workdir', ROOT, 'status', '-o', 'json'],
    { encoding: 'utf8', timeout: 60_000 },
  )
  try {
    return stackSchema.parse(JSON.parse(stdout))
  } catch {
    // Without the cause: what was printed can hold keys.
    throw new Error(
      'The account flows need the local Supabase stack with its sign-in service and mail catcher. Start it with: npx supabase start',
    )
  }
}

/** The flows make and delete people with the secret key, so a stack elsewhere is refused. */
function onThisComputer(stack: Stack): Stack {
  for (const key of ['API_URL', 'MAILPIT_URL'] as const) {
    if (!['127.0.0.1', 'localhost'].includes(new URL(stack[key]).hostname)) {
      throw new Error(`The account flows run only against this computer: ${key} leads elsewhere`)
    }
  }
  return stack
}

/** The local stack's addresses and keys. Never print them. Asked once: the test workers inherit the answer. */
export function localStack(): Stack {
  const known = process.env[HANDED_ON]
  const stack = onThisComputer(known ? stackSchema.parse(JSON.parse(known)) : ask())
  process.env[HANDED_ON] = JSON.stringify(stack)
  return stack
}
