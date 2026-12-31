import { Inter } from 'next/font/google'

/** The only typeface (FR-008). Here because app/global-error.tsx stands in for the root layout. */
export const inter = Inter({ variable: '--font-inter', subsets: ['latin'] })
