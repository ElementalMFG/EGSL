// Stands in for Cloudflare's half of the robot check on the server of the flows, so that nothing goes out. The site
// is started with `NODE_OPTIONS=--import=<this file>` (playwright.accounts.config.ts); its own code is unchanged.
//
// The token itself says what happens: support/robots.ts makes `pass.<uuid>`, `refuse.<uuid>` and `hang.<uuid>`.

const CHECK = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
// Cloudflare's published test secret.
const SECRET = '1x0000000000000000000000000000000AA'

const real = globalThis.fetch
const used = new Set()

const refusal = (why) => Response.json({ success: false, 'error-codes': [why] })

function judge({ secret, response: token }) {
  if (secret !== SECRET) return refusal('invalid-input-secret')
  if (typeof token !== 'string' || !/^pass\.[\da-f-]{36}$/.test(token))
    return refusal('invalid-input-response')
  if (used.has(token)) return refusal('timeout-or-duplicate')
  used.add(token)
  return Response.json({
    success: true,
    'error-codes': [],
    challenge_ts: new Date().toISOString(),
    hostname: 'example.com',
  })
}

globalThis.fetch = async function fetch(input, init) {
  const url = new URL(input instanceof Request ? input.url : String(input))
  if (!/(^|\.)cloudflare\.com$/.test(url.hostname)) return real(input, init)
  if (url.href !== CHECK) throw new TypeError(`The flows do not call ${url.hostname}${url.pathname}`)

  const request = new Request(input, init)
  const fields = request.headers.get('content-type')?.includes('json')
    ? await request.json()
    : Object.fromEntries(await request.formData())
  if (!String(fields.response).startsWith('hang.')) return judge(fields)
  // The caller's own signal: that of the copy above can be garbage-collected, and then nobody hears of the abort.
  const signal = init?.signal ?? input.signal
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason)
    else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
}
