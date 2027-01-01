import type { Metadata } from 'next'
import { ChevronDownIcon } from 'lucide-react'
import { PauseEffects } from '@/components/effects/pause-effects'
import { SparkleScene } from '@/components/effects/sparkle-scene'
import { SiteFrame } from '@/components/shell/site-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { readPublicSettings } from '@/lib/settings/public-settings'

const TITLE = 'Endless sparkle'

export const metadata: Metadata = { title: TITLE }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

const COPY = 'hero-title absolute inset-x-0 top-0 -z-10 text-balance select-none'
const LINE = 'heading-gradient mx-auto block w-fit max-w-full'

/** Everything that moves for ever, with its pause button, placed as in the hero of the home page. */
export default async function SparklePage() {
  assertReferencePage()

  return (
    <SiteFrame settings={await readPublicSettings()}>
      <section className="relative isolate -mt-(--header-height) flex min-h-svh flex-col items-center px-4 pt-[calc(var(--header-height)+1.5rem)] pb-5 text-center">
        <SparkleScene />

        <div className="my-auto flex w-full flex-col items-center gap-6 md:gap-7">
          <div className="relative isolate w-full max-w-4xl">
            <div aria-hidden="true" data-copy className={`${COPY} title-breath`}>
              <span className={LINE}>{TITLE}</span>
            </div>
            <div aria-hidden="true" data-copy className={`${COPY} title-shade`}>
              <span className="mx-auto block w-fit max-w-full">{TITLE}</span>
            </div>
            <h1 className="hero-title text-balance">
              <span className={LINE}>{TITLE}</span>
            </h1>
          </div>
          <p className="text-muted-foreground max-w-2xl text-lg text-balance md:text-xl">
            The sparkle, the breathing title and the scroll cue, with the one button that stops them all.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="cue border-neon-green/60 text-neon-green mt-5 flex size-11 items-center justify-center rounded-full border-2"
        >
          <ChevronDownIcon className="size-6" />
        </div>

        <PauseEffects />
      </section>
    </SiteFrame>
  )
}
