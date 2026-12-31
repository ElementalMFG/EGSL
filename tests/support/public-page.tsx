import type { ReactNode } from 'react'
import { prerender } from 'react-dom/static'
import SiteLayout from '@/app/(site)/layout'
import type { PublicSettings, PublicSettingsResult } from '@/lib/settings/public-settings'

// Sample settings, and pages in the public frame as the server sends them. A test that shows a page
// mocks `readPublicSettings` itself, because vi.mock works only in the file that calls it.

export const PHONE = '+1 (555) 010-0100'
export const EMAIL = 'sample@example.com'
export const FACEBOOK = 'https://www.facebook.com/sample'
export const INSTAGRAM = 'https://www.instagram.com/sample/'

export const complete: PublicSettings = {
  name: 'Sample name',
  tagline: 'Sample tagline',
  phone: PHONE,
  email: EMAIL,
  facebook: FACEBOOK,
  instagram: INSTAGRAM,
}
export const given = (changes: Partial<PublicSettings> = {}): PublicSettingsResult => ({
  ok: true,
  settings: { ...complete, ...changes },
})
export const unreadable: PublicSettingsResult = { ok: false }

/** Puts the server's HTML for these elements into the document. */
export async function show(node: ReactNode) {
  const { prelude } = await prerender(node, {
    // Everything in place, never in a later chunk that a script would move.
    progressiveChunkSize: Number.POSITIVE_INFINITY,
    onError: (error) => {
      throw error
    },
  })
  document.body.innerHTML = await new Response(prelude as ReadableStream<Uint8Array>).text()
}

/** Shows a page inside the public frame. */
export async function showInFrame(Page: () => ReactNode | Promise<ReactNode>) {
  const props: LayoutProps<'/'> = { children: <Page />, params: Promise.resolve({}) }
  await show(await SiteLayout(props))
}
