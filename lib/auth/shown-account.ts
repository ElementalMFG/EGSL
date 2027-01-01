import 'server-only'
import { cookies } from 'next/headers'
import { readAccess } from '@/lib/auth/access'
import { BY_LINK_COOKIE } from '@/lib/auth/session-cookies'

/** What the header says about the person who is asking. */
export type ShownAccount = {
  email: string
  isAdmin: boolean
  /** A link from an email signed them in a moment ago. */
  byLink: boolean
}

export async function readShownAccount(): Promise<ShownAccount | null> {
  const { access, person } = await readAccess()
  if (!person) return null
  return {
    email: person.email,
    isAdmin: access !== 'customer',
    byLink: (await cookies()).has(BY_LINK_COOKIE),
  }
}
