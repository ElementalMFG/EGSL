import { defineConfig, devices } from '@playwright/test'
import { ROBOT_KEYS, ROBOTS_NODE_OPTIONS } from './e2e/accounts/support/robots.ts'
import { JOBS_SECRET, localStack, PROVIDER_PORT, SITE_PORT, SITE_URL } from './e2e/accounts/support/stack.ts'

// The flows of sign-in, against the real service and mail catcher of the local stack (specs/006 research
// R12). Everything else about the site is tested with playwright.config.ts, which needs no stack.

const stack = localStack()
// The name under which a container reaches this computer (supabase/config.jsonc, .env.example).
const PROVIDER_HOST = 'host.docker.internal'

export default defineConfig({
  testDir: './e2e/accounts',
  // Not below test-results: a run of the other tests empties that folder.
  outputDir: './test-results-accounts',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // One after the other: the limits of sign-in count across the whole site.
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: SITE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The browser is sent to the stand-in too, and outside a container that name leads nowhere.
    launchOptions: { args: [`--host-resolver-rules=MAP ${PROVIDER_HOST} 127.0.0.1`] },
  },
  projects: [{ name: 'accounts' }],
  // Awaited by what they print, for the reason in playwright.config.ts.
  webServer: [
    {
      command: 'node e2e/accounts/support/provider.mjs',
      wait: { stdout: /listening/ },
      env: {
        PORT: String(PROVIDER_PORT),
        ISSUER: `http://${PROVIDER_HOST}:${PROVIDER_PORT}/v2.0`,
        CLIENT_ID: 'eg-accounts',
      },
    },
    {
      command: `npm run build && node_modules/.bin/next start -p ${SITE_PORT}`,
      wait: { stdout: /Ready in/ },
      timeout: 300_000,
      // These override `.env.local`; blank means "not set".
      env: {
        ACCOUNTS_BUILD: '1',
        NEXT_PUBLIC_SUPABASE_URL: stack.API_URL,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: stack.PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: stack.SECRET_KEY,
        NEXT_PUBLIC_SITE_URL: SITE_URL,
        AUTH_HASH_KEY: 'accounts-hash-'.repeat(3),
        JOBS_SECRET,
        MAILPIT_URL: stack.MAILPIT_URL,
        RESEND_API_KEY: '',
        EMAIL_FROM: 'site@example.test',
        OWNER_ALERT_EMAIL: '',
        AUTH_PROVIDERS: 'azure',
        // Cloudflare's published test keys; a stand-in answers for its service.
        ...ROBOT_KEYS,
        NODE_OPTIONS: ROBOTS_NODE_OPTIONS,
        // Each test is a visitor of its own by sending its own x-forwarded-for.
        TRUST_PROXY_HEADER: '1',
      },
    },
  ],
})
