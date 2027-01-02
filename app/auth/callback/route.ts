import { finishProvider } from '@/lib/auth/providers'
import { pageAfter, signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

/** The way back from Google and Microsoft. Whoever is refused is on the sign-in page again, and reads why. */
export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const given = (name: string) => params.get(name) ?? undefined
  const result = await finishProvider({
    code: given('code'),
    error: given('error'),
    errorCode: given('error_code'),
    errorDescription: given('error_description'),
  })

  const site = clientEnv.NEXT_PUBLIC_SITE_URL
  const signInPage = signInAddress('/login', result.next, site)
  const Location = result.ok
    ? pageAfter(result.access, result.next, site)
    : // Our own word for it, never one of the provider: anybody can write an address that leads here.
      `${signInPage}${signInPage.includes('?') ? '&' : '?'}reason=${result.reason}`
  return new Response(null, {
    status: 303,
    headers: { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer', Location },
  })
}
