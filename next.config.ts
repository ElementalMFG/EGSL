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
  // `next dev` would print what every form sends and keeps: passwords, the keys of code apps, set-up codes.
  logging: { serverFunctions: false },
  cacheComponents: true,
  partialPrefetching: true,
  // proxy.ts marks what a customer asks for below /admin. A rewrite of its own would name itself in a header
  // of the answer; this one leaves the same answer as any address that does not exist.
  rewrites: async () => ({
    beforeFiles: [
      {
        // Any address: proxy.ts has decided, and knows more ways to write /admin than a pattern here.
        source: '/:path*',
        has: [{ type: 'header', key: 'x-eg-hidden', value: '1' }],
        destination: '/page-not-found',
      },
    ],
    afterFiles: [],
    fallback: [],
  }),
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
