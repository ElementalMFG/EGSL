import type { NextConfig } from 'next'
import { parseEnv } from './lib/env/schema.ts'

// Stop the build and the server here when configuration is missing or malformed.
parseEnv(process.env)

// Pin the project root so builds never pick up lockfiles or files from parent directories.
const root = import.meta.dirname

const nextConfig: NextConfig = {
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
