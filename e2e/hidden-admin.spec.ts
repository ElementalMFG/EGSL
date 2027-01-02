import { type APIRequestContext, expect, test } from '@playwright/test'

// 006 T018: for a customer, every address below /admin answers like one that does not exist (research R5). Only
// a running server shows the headers that visitors get. Until there are pages below /admin this proves little;
// with them, /%61dmin once had another Cache-Control. The stand-in for Supabase calls everybody a customer.

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

function customerCookie() {
  const expires = Math.floor(Date.now() / 1000) + 3600
  const claims = { sub: '00000000-0000-4000-8000-000000000001', exp: expires, role: 'authenticated' }
  const session = {
    access_token: `${part({ alg: 'ES256', typ: 'JWT' })}.${part(claims)}.c2lnbmF0dXJl`,
    refresh_token: 'none',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expires,
    user: { id: claims.sub },
  }
  return `sb-127-auth-token=base64-${part(session)}`
}

async function answerOf(request: APIRequestContext, path: string) {
  const response = await request.get(path, { headers: { cookie: customerCookie() }, maxRedirects: 0 })
  const headers = Object.fromEntries(Object.entries(response.headers()).filter(([name]) => name !== 'date'))
  return { status: response.status(), headers, body: await response.text() }
}

for (const path of ['/admin', '/admin/team', '/%61dmin', '/admin%2Fteam', '/admin/a/b?c=d']) {
  test(`a customer cannot tell ${path} from an address that does not exist`, async ({ request }) => {
    // All these addresses share one page, which is renewed once a minute. Between two answers it may change, for
    // every address alike; what tells them apart would do so each time.
    await expect(async () => {
      const unknown = await answerOf(request, '/nowhere')
      expect(unknown.status).toBe(404)
      expect(unknown.headers['cache-control']).toContain('no-store')
      expect(await answerOf(request, path)).toEqual(unknown)
    }).toPass({ timeout: 10_000 })
  })
}

// Whoever asks when that page is renewed would leave the address in the links of everybody after.
test('the links of a page that does not exist name no address that somebody asked for', async ({
  request,
}) => {
  const { body } = await answerOf(request, '/nowhere')
  expect(body).toContain('href="/login"')
  expect(body).not.toContain('?next=')
})
