// The browser tests' stand-in for Supabase's public_settings() (specs/002 research R11), because the CI
// browser job has no database. A test changes a value with PUT /__test/settings, makes every reading fail with
// POST /__test/fail, and undoes both with POST /__test/reset.
import { createServer } from 'node:http'
import { text } from 'node:stream/consumers'

// The public 'set' rows of supabase/seed/10-settings.sql; a Vitest test keeps the two equal.
const SEED = {
  'business.name': 'E.G. Sound & Lighting',
  'business.tagline': 'Creating Experiences for People to Experience Creation',
  'business.mission':
    'E.G. Sound & Lighting offers a wide variety of elegant and intelligent installations to meet your needs in Events Production, Event Management, Sound & Lighting, Stage Design, Stage, Dome and Equipment Rentals and Art Installations. Our design and support serve as a medium to take part in a community and movement that not only symbolize progressive themes and aesthetics but combined with a vision that is a lifestyle built around making event production more accessible and collaborative than ever before.',
  'business.vision':
    'We support your event with incredible versatile builds and structures, which we can populate with all the sound and lighting needed, designed and deployed with strict environmental standards, sustainable development and intersectional living in mind.',
  'business.value':
    'We seek to thrive, inspire and transform your event experiences and locations into awe-inspiring works of art. Our projects also take us to where we can meet exciting new people while traveling, building results fast and handling all equipment big and small. With diligent, hard work and the drive to create the best possible experience for our clients and their clients and attendees, we help you build the dream.',
  'social.facebook': 'https://www.facebook.com/egsoundlighting',
  'social.instagram': 'https://instagram.com/e.g._sound_and_lighting/',
}

export function createSettingsServer() {
  const settings = new Map(Object.entries(SEED))
  let failing = false

  function reset() {
    failing = false
    settings.clear()
    for (const [key, value] of Object.entries(SEED)) settings.set(key, value)
  }

  /** `{ key: value }` sets each key; a `null` value removes it. */
  function change(body) {
    const changes = JSON.parse(body)
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new TypeError()
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) settings.delete(key)
      else settings.set(key, value)
    }
  }

  return createServer(async (request, response) => {
    switch (`${request.method} ${request.url}`) {
      case 'POST /rest/v1/rpc/public_settings': {
        if (failing) {
          response.writeHead(500).end('the test asked for a failure')
          return
        }
        const rows = Array.from(settings, ([key, value]) => ({ key, value }))
        response.writeHead(200, { 'content-type': 'application/json' })
        response.end(JSON.stringify(rows))
        return
      }
      // Whoever brings a session is a customer, for proxy.ts (e2e/hidden-admin.spec.ts). Pages check the signature.
      case 'POST /rest/v1/rpc/my_access':
        response.writeHead(200, { 'content-type': 'application/json' }).end('"customer"')
        return
      case 'POST /rest/v1/rpc/touch_admin_session':
        response.writeHead(200, { 'content-type': 'application/json' }).end('false')
        return
      case 'PUT /__test/settings':
        try {
          change(await text(request))
          response.writeHead(204).end()
        } catch {
          response.writeHead(400).end('expected a JSON object of settings')
        }
        return
      case 'POST /__test/fail':
        failing = true
        response.writeHead(204).end()
        return
      case 'POST /__test/reset':
        reset()
        response.writeHead(204).end()
        return
      default:
        response.writeHead(404).end()
    }
  })
}

// Playwright runs this file; the Vitest test imports it.
if (import.meta.main) {
  const port = Number(process.env.PORT)
  // playwright.config.ts waits for this line.
  createSettingsServer().listen(port, '127.0.0.1', () => console.log(`settings server listening on ${port}`))
}
