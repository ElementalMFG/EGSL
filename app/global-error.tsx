'use client'

import type { ErrorInfo } from 'next/error'
import { Reference, TryAgain } from '@/components/blocks/fault'
import { MessageCard } from '@/components/blocks/message-card'
import { CONFIRMED_NAME } from '@/lib/settings/confirmed'
import { inter } from './fonts'
import './globals.css'

/**
 * The frame itself failed. This stands in for the root layout, so it brings the styles, typeface and title
 * with it, and it reads no settings, which may be what failed (research R7).
 */
export default function GlobalError({ error, retry }: Pick<ErrorInfo, 'error' | 'retry'>) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="relative flex min-h-full flex-col">
        <title>{`Something went wrong | ${CONFIRMED_NAME}`}</title>
        {/* The one from Next.js goes with the frame; without it a phone may show the page tiny. */}
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <div aria-hidden="true" className="haze pointer-events-none absolute inset-0 -z-10" />
        <main className="flex flex-1 flex-col">
          <MessageCard
            alert
            title="Something went wrong"
            description="Sorry, we cannot show our site right now. Please try again in a moment."
            above={
              <div className="flex flex-col items-center gap-3 text-center">
                <div
                  aria-hidden="true"
                  className="gradient-neon text-primary-foreground flex size-16 items-center justify-center rounded-lg text-2xl font-extrabold"
                >
                  EG
                </div>
                <p className="text-xl font-bold">{CONFIRMED_NAME}</p>
              </div>
            }
          >
            <TryAgain retry={retry} size="lg" />
            <Reference error={error} />
          </MessageCard>
        </main>
      </body>
    </html>
  )
}
