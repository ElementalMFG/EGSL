import { signOut } from '@/lib/auth/service'
import { signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

const NEVER_KEPT = { 'Cache-Control': 'private, no-store' }

/** Another website could send its visitors here with a form of its own. */
function isFromElsewhere({ headers }: Request): boolean {
  const from = headers.get('sec-fetch-site')
  if (from) return from !== 'same-origin'
  const origin = headers.get('origin')
  return origin !== null && origin !== new URL(clientEnv.NEXT_PUBLIC_SITE_URL).origin
}

/**
 * Signs out on this device. A plain form leads here, not a Server Action: Next.js keeps the last pages hidden in the
 * browser, and only a whole new page drops them (specs/006 research R14).
 */
export async function POST(request: Request): Promise<Response> {
  if (isFromElsewhere(request)) return new Response(null, { status: 403, headers: NEVER_KEPT })
  const next = (await request.formData().catch(() => null))?.get('next')
  await signOut('this')
  const page = signInAddress('/login', typeof next === 'string' ? next : null, clientEnv.NEXT_PUBLIC_SITE_URL)
  return new Response(null, { status: 303, headers: { ...NEVER_KEPT, Location: page } })
}
