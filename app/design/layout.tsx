import type { Metadata } from 'next'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'

// The reference pages (specs/002 research R8). No frame here: each page adds the one it shows.
export const metadata: Metadata = {
  // The template is repeated because a plain string would drop it for the pages below.
  title: { default: 'Reference', template: `%s | ${CONFIRMED_NAME}` },
  robots: { index: false, follow: false },
}

export default function DesignLayout({ children }: LayoutProps<'/design'>) {
  return children
}
