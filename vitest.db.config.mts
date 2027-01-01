import { defineConfig } from 'vitest/config'

// Tests that need the local database: `npm run test:db:parallel`. `npm test` leaves them out.
// Long limits: each connection is a process in the container, and opening 20 at once takes long on a busy machine.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
