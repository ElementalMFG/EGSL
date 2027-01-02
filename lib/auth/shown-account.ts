import 'server-only'
import { cookies } from 'next/headers'
import { readAccess } from '@/lib/auth/access'
import { type Note, NOTE_COOKIE, noteOf } from '@/lib/auth/note'

/** What the header says about the person who is asking. */
export type ShownAccount = {
  email: string
  isAdmin: boolean
  /** What happened a moment ago, for one line on the next page. */
  note: Note | null
  /** The same as yes or no, until the header reads `note`. */
  byLink: boolean
}

export async function readShownAccount(): Promise<ShownAccount | null> {
  const { access, person } = await readAccess()
  if (!person) return null
  const note = noteOf((await cookies()).get(NOTE_COOKIE)?.value)
  return {
    email: person.email,
    isAdmin: access !== 'customer',
    note,
    byLink: note !== null,
  }
}
