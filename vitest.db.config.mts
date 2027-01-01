import { defineConfig } from 'vitest/config'

// Tests that need the local database: `npm run test:db:parallel`. `npm test` leaves them out.
export default defineConfig({
  test: { environment: 'node', include: ['tests/db/**/*.test.ts'], testTimeout: 30_000, hookTimeout: 30_000 },
})
