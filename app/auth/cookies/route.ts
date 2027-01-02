import { cookies } from 'next/headers'
import { readAccess } from '@/lib/auth/access'
import { pageAfter, signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

/**
 * A stop on the way after a browser got its first cookies from us. When they do not come back, it blocks them, and the
 * sign-in page says so. Otherwise it leads on at once: to the code of an email (`step=code`), or to `next`.
 */
export async function GET(request: Request): Promise<Response> {
  // After an action Next asks by itself first, with the cookies that the action has just set, which proves nothing. With
  // no page in the answer the browser comes here itself.
  if (request.headers.get('accept')?.startsWith('text/x-component'))
    return new Response(null, { status: 204 })

  const params = new URL(request.url).searchParams
  const site = clientEnv.NEXT_PUBLIC_SITE_URL
  const next = params.get('next')
  const signInPage = signInAddress('/login', next, site)
  const leadTo = (Location: string) =>
    new Response(null, { status: 303, headers: { 'Cache-Control': 'private, no-store', Location } })

  if ((await cookies()).getAll().length === 0) {
    return leadTo(`${signInPage}${signInPage.includes('?') ? '&' : '?'}cookies=blocked`)
  }
  if (params.get('step') === 'code') return leadTo('/login/code')
  const { access, person } = await readAccess()
  return leadTo(person ? pageAfter(access, next, site) : signInPage)
}
