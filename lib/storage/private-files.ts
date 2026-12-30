import 'server-only'
import { createAdminSupabase } from '@/lib/supabase/admin'

// Without the m flag, $ matches only at the very end, so a trailing newline is refused.
const SEGMENT = /^[A-Za-z0-9._-]+$/
const MAX_LIFETIME_SECONDS = 3600

/**
 * A short-lived link to a file in `private-files`, valid for `expiresIn` seconds (a whole number
 * from 1 to 3600).
 *
 * `path` is one or more `/`-separated segments of `A-Z a-z 0-9 . _ -`, none of them `.` or `..`.
 * Anything else is refused, because storage-js puts the path into a URL, which can rewrite or cut it
 * and so sign a different file. Uploads must therefore use generated file names, not the user's.
 *
 * The link is signed with the secret key, which bypasses access rules, and anyone holding it can open
 * it: the caller must check who is asking, and that they may see this path, before calling.
 */
export async function createPrivateFileUrl(path: string, expiresIn = 300): Promise<string> {
  if (!path.split('/').every((segment) => SEGMENT.test(segment) && segment !== '.' && segment !== '..')) {
    throw new Error(
      'Private file path refused: each segment must use only A-Z a-z 0-9 . _ - and not be . or ..',
    )
  }
  if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > MAX_LIFETIME_SECONDS) {
    throw new RangeError('Private file link lifetime must be a whole number of seconds from 1 to 3600')
  }
  const { data, error } = await createAdminSupabase()
    .storage.from('private-files')
    .createSignedUrl(path, expiresIn)
  // The storage error is dropped, not chained: it can carry the path into logs.
  if (error) throw new Error('Could not create a link to a private file')
  return data.signedUrl
}
