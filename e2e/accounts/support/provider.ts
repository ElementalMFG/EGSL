import type { AuthError } from '@supabase/supabase-js'
import { PROVIDER_PORT, SITE_URL } from './stack.ts'

export type Microsoft =
  | {
      /** Null: the account has none, or the person does not give it. */
      email: string | null
      name?: string
      subject?: string
      /** What Microsoft says about the address in `xms_edov`; left out, it says nothing. */
      edov?: boolean | string | number
      /** What the service makes of it, when that is to be something else. */
      verified?: boolean
    }
  | { error: 'access_denied' }

/** Says what happens at the stand-in the next time somebody is sent there. */
export async function nextAtMicrosoft(person: Microsoft): Promise<void> {
  const response = await fetch(`http://127.0.0.1:${PROVIDER_PORT}/__test/person`, {
    method: 'PUT',
    body: JSON.stringify(person),
  })
  if (!response.ok) throw new Error(`The stand-in provider answered ${response.status}`)
}

/**
 * Goes the way of a browser without one: from the service to the stand-in and back, up to the door of our site.
 * Returns the address there, with what the service answers.
 */
export async function throughMicrosoft(started: {
  data: { url: string | null }
  error: AuthError | null
}): Promise<URL> {
  if (started.error || !started.data.url) throw started.error ?? new Error('There is no address to start at')
  let url = new URL(started.data.url)
  for (let step = 0; step < 5; step++) {
    // The name by which the service's container knows this computer leads nowhere outside it.
    if (url.hostname === 'host.docker.internal') url.hostname = '127.0.0.1'
    const response = await fetch(url, { redirect: 'manual' })
    const next = response.headers.get('location')
    if (!next) throw new Error(`${url.pathname} answered ${response.status} and leads nowhere`)
    url = new URL(next, url)
    if (url.origin === SITE_URL) return url
  }
  throw new Error('The way through Microsoft does not end')
}
