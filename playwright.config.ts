import { defineConfig, devices } from '@playwright/test'

const PORT = 3100
const SETTINGS_PORT = 3199

// Firefox and WebKit run the journeys only (specs/002 research R10).
const JOURNEYS = /\/(shell|home|keyboard|errors)\.spec\.ts$/
// Changes the settings every page shows, so it runs alone, after all the other projects.
const SETTINGS_CHANGE = /\/settings-change\.spec\.ts$/
// Measures time, so it runs alone too, as the very last.
const SPEED = /\/performance\.spec\.ts$/

// They need the real sign-in service, so they have playwright.accounts.config.ts.
const ACCOUNTS = /\/e2e\/accounts\//

export default defineConfig({
  testDir: './e2e',
  testIgnore: ACCOUNTS,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Half the cores is too many here: three browser engines at once starve each other and time out.
  workers: process.env.CI ? undefined : 6,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [ACCOUNTS, SETTINGS_CHANGE, SPEED],
    },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: [ACCOUNTS, SETTINGS_CHANGE, SPEED] },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: JOURNEYS },
    { name: 'safari', use: { ...devices['iPhone 15'] }, testMatch: JOURNEYS },
    {
      name: 'settings-change',
      use: { ...devices['Desktop Chrome'] },
      testMatch: SETTINGS_CHANGE,
      dependencies: ['desktop', 'mobile', 'firefox', 'safari'],
    },
    {
      name: 'speed',
      // One point of the screen is one pixel here: the processor paints, and no graphics chip helps it.
      // Recording what happens would be measured too.
      use: { ...devices['Pixel 7'], deviceScaleFactor: 1, trace: 'off', screenshot: 'off' },
      testMatch: SPEED,
      workers: 1,
      dependencies: ['settings-change'],
    },
  ],
  // Started in this order: the build already reads the settings. Each is awaited by what it prints, not
  // by `port` or `url`: Playwright would first probe the free port, and under WSL mirrored networking
  // that probe hangs for two minutes. A port already taken makes the server, and so the run, fail.
  webServer: [
    {
      command: 'node e2e/support/settings-server.mjs',
      wait: { stdout: /listening/ },
      env: { PORT: String(SETTINGS_PORT) },
    },
    {
      // E2E runs against a production build, the way customers get it. No `npx` wrapper around the
      // server, so it stops at once.
      command: `npm run build && node_modules/.bin/next start -p ${PORT}`,
      wait: { stdout: /Ready in/ },
      timeout: 300_000,
      // These override the shell's and `.env.local`'s values: the site must use the stand-in.
      env: {
        NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${SETTINGS_PORT}`,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'placeholder',
        SUPABASE_SECRET_KEY: 'placeholder',
        NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
        ENABLE_REFERENCE_PAGE: '1',
        AUTH_HASH_KEY: 'placeholder-'.repeat(3),
        JOBS_SECRET: 'placeholder-'.repeat(3),
        // Blank means "not set", whatever `.env.local` says.
        MAILPIT_URL: '',
        AUTH_PROVIDERS: '',
        NEXT_PUBLIC_APPLE_CLIENT_ID: '',
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
        TURNSTILE_SECRET_KEY: '',
        TRUST_PROXY_HEADER: '',
      },
    },
  ],
})
