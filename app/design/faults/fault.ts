import 'server-only'
import { cookies } from 'next/headers'

/**
 * The fault of these pages. The cookie takes it away, so that "Try again" has something to bring back. Its
 * words must never reach a visitor; e2e/errors.spec.ts looks for them.
 */
export async function failUnlessFixed(): Promise<void> {
  if ((await cookies()).get('fault')?.value !== 'fixed') throw new Error('Sample fault: secret-detail-42')
}
