import 'server-only'
import { createAdminSupabase } from '@/lib/supabase/admin'

/**
 * A short-lived link to a file in `private-files`, valid for `expiresIn` seconds. It is signed with
 * the secret key, which bypasses access rules, and anyone holding the link can open it: the caller
 * must check who is asking, and that they may see this path, before calling.
 */
export async function createPrivateFileUrl(path: string, expiresIn = 300): Promise<string> {
  const { data, error } = await createAdminSupabase()
    .storage.from('private-files')
    .createSignedUrl(path, expiresIn)
  // The storage error is dropped, not chained: it can carry the path into logs.
  if (error) throw new Error('Could not create a link to a private file')
  return data.signedUrl
}
