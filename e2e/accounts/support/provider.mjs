// Plays Microsoft for the account flows (specs/006 research R9 and R12). The local sign-in service is told its
// address in supabase/config.jsonc. Nobody types a password here: a test says with PUT /__test/person who
// signs in next, or with { "error": "access_denied" } that the person cancels.
//
// One difference from the real one: the service knows Microsoft by its issuer, and reads `xms_edov` only from
// there. This issuer is another, so the token carries what the service would have made of `xms_edov`:
// `email_verified`, and the claim itself under `custom_claims`, where it ends up in the identity.
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'

/** What the service takes for a proven address. Also when Microsoft says nothing about it! */
const PROVEN = [undefined, true, '1', 'true']

const encode = (part) => Buffer.from(JSON.stringify(part)).toString('base64url')

/** `issuer` is the address under which the sign-in service reaches this server, with `/v2.0`. */
export function createProvider({ issuer, clientId }) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  // The service keeps our key for a while, so each start has a name of its own and is fetched afresh.
  const kid = randomUUID()
  const base = issuer.replace(/\/v2\.0$/, '')
  /** Who signs in next, and who signs in with each code given out. */
  let next = null
  const codes = new Map()

  function idToken({ email, name, subject, edov, verified = PROVEN.includes(edov) }, nonce) {
    const now = Math.floor(Date.now() / 1000)
    const claims = {
      iss: issuer,
      aud: clientId,
      sub: subject,
      iat: now,
      exp: now + 600,
      ...(nonce && { nonce }),
      name,
      email,
      email_verified: verified,
      ...(edov !== undefined && { custom_claims: { xms_edov: edov } }),
    }
    const body = `${encode({ alg: 'RS256', typ: 'JWT', kid })}.${encode(claims)}`
    return `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`
  }

  return createServer(async (request, response) => {
    const json = (status, body) =>
      response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
    const url = new URL(request.url ?? '/', base)

    switch (`${request.method} ${url.pathname}`) {
      case 'GET /v2.0/.well-known/openid-configuration':
        return json(200, {
          issuer,
          authorization_endpoint: `${base}/oauth2/v2.0/authorize`,
          token_endpoint: `${base}/oauth2/v2.0/token`,
          jwks_uri: `${base}/discovery/v2.0/keys`,
          id_token_signing_alg_values_supported: ['RS256'],
          response_types_supported: ['code'],
          subject_types_supported: ['pairwise'],
        })
      case 'GET /discovery/v2.0/keys':
        return json(200, {
          keys: [{ ...publicKey.export({ format: 'jwk' }), kid, use: 'sig', alg: 'RS256' }],
        })
      case 'GET /oauth2/v2.0/authorize': {
        const back = url.searchParams.get('redirect_uri')
        if (!next || !back || url.searchParams.get('client_id') !== clientId) {
          return json(400, { error: 'invalid_request' })
        }
        const answer = new URL(back)
        answer.searchParams.set('state', url.searchParams.get('state') ?? '')
        if (next.error) {
          answer.searchParams.set('error', next.error)
          answer.searchParams.set('error_description', 'The test asked for this.')
        } else {
          const code = randomUUID()
          codes.set(code, { person: next, nonce: url.searchParams.get('nonce') })
          answer.searchParams.set('code', code)
        }
        return response.writeHead(302, { location: answer.href }).end()
      }
      case 'POST /oauth2/v2.0/token': {
        const code = new URLSearchParams(await text(request)).get('code') ?? ''
        const given = codes.get(code)
        codes.delete(code) // A code counts once.
        if (!given) return json(400, { error: 'invalid_grant' })
        return json(200, {
          access_token: randomUUID(),
          token_type: 'Bearer',
          expires_in: 600,
          id_token: idToken(given.person, given.nonce),
        })
      }
      case 'PUT /__test/person': {
        try {
          const person = JSON.parse(await text(request))
          if (!person.error && person.email !== null && !person.email) throw new TypeError()
          // The same address is the same account, unless the test names another.
          const subject = createHash('sha256').update(String(person.email)).digest('hex')
          next = { name: 'Test Person', subject, ...person }
          return response.writeHead(204).end()
        } catch {
          return response
            .writeHead(400)
            .end('expected { email (null for none), name?, subject?, edov?, verified? } or { error }')
        }
      }
      default:
        return response.writeHead(404).end()
    }
  })
}

// playwright.accounts.config.ts runs this file and waits for the line it prints.
if (import.meta.main) {
  const { PORT, ISSUER, CLIENT_ID } = process.env
  // On every address of this computer, because the service calls from inside a container.
  createProvider({ issuer: ISSUER, clientId: CLIENT_ID }).listen(Number(PORT), '0.0.0.0', () =>
    console.log(`stand-in provider listening on ${PORT}`),
  )
}
