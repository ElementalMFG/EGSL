import { readShownAccount } from '@/lib/auth/shown-account'

/** Whose account the header shows, for a page that is the same for everybody. Only ever that of who is asking. */
export async function GET(): Promise<Response> {
  return Response.json(await readShownAccount(), { headers: { 'Cache-Control': 'private, no-store' } })
}
