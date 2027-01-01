import type { NextConfig } from 'next'
import { parseEnv } from './lib/env/schema.ts'

// Stop the build and the server here when configuration is missing or malformed.
parseEnv(process.env)

// Pin the project root so builds never pick up lockfiles or files from parent directories.
const root = import.meta.dirname

// The account flows build beside a running site, so they have a folder and a tsconfig of their own; Next.js
// would otherwise add the folder's types to tsconfig.json.
const accounts = process.env.ACCOUNTS_BUILD === '1'

const nextConfig: NextConfig = {
  distDir: accounts ? '.next-accounts' : '.next',
  typescript: { tsconfigPath: accounts ? 'tsconfig.accounts.json' : 'tsconfig.json' },
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingRoot: root,
  turbopack: {
    root,
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
