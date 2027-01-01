import 'server-only'
import { notFound } from 'next/navigation'
import { serverEnv } from '@/lib/env/server'

/**
 * Every page under app/design calls this first. Without ENABLE_REFERENCE_PAGE=1 the page is "not
 * found". The pages are prerendered, so the switch is read when the site is built (research R8).
 */
export function assertReferencePage(): void {
  if (serverEnv.ENABLE_REFERENCE_PAGE !== '1') notFound()
}
