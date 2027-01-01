import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // `server-only` throws outside the `react-server` condition; tests get its empty build.
      'server-only': fileURLToPath(new URL('./node_modules/server-only/empty.js', import.meta.url)),
    },
  },
  test: {
    // Node by default; component tests opt in with `// @vitest-environment jsdom`.
    environment: 'node',
    include: ['**/*.test.{ts,tsx}'],
    // tests/db needs the local database: vitest.db.config.mts.
    exclude: ['node_modules/**', 'e2e/**', 'tests/db/**', '.next/**', '.next-accounts/**'],
    setupFiles: ['./vitest.setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['lib/**'],
      // Domain logic (pricing, availability) is where a missed case costs money.
      thresholds: { 'lib/domain/**': { lines: 90, branches: 90 } },
    },
  },
})
