import type { Metadata, Viewport } from 'next'
import { inter } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  title: { template: '%s | E.G. Sound & Lighting', default: 'E.G. Sound & Lighting' },
}

export const viewport: Viewport = { colorScheme: 'dark' }

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="relative flex min-h-full flex-col">{children}</body>
    </html>
  )
}
