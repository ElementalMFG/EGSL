import { Suspense } from 'react'
import Link from 'next/link'
import { Wordmark } from '@/components/blocks/wordmark'
import { buttonVariants } from '@/components/ui/button'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import { readPublicSettings } from '@/lib/settings/public-settings'
import { Stage } from './stage'

// At most 800 pixels wide: the logo's real size on a screen with two dots to a pixel.
const LOGO_SIZES = '(min-width: 864px) 800px, 94vw'

function Title({ name = CONFIRMED_NAME, tagline = CONFIRMED_TAGLINE }: { name?: string; tagline?: string }) {
  return (
    <>
      <h1 className="w-full">
        <Wordmark alt={name} sizes={LOGO_SIZES} preload className="h-auto w-full" />
      </h1>
      {/* The logo mirrored in the stage floor. */}
      <Wordmark
        alt=""
        sizes={LOGO_SIZES}
        loading="eager"
        className="stage-reflection -mt-[2.5%] h-auto w-full"
      />
      <p className="stage-text max-w-xl text-xl text-balance md:text-2xl">{tagline}</p>
    </>
  )
}

async function CurrentTitle() {
  const result = await readPublicSettings()
  return result.ok ? <Title name={result.settings.name} tagline={result.settings.tagline} /> : <Title />
}

/** A simple branded page until 003 builds the real one (FR-017). */
export default function HomePage() {
  return (
    // The light starts behind the header, which is clear at the top of the page.
    <section className="relative isolate -mt-(--header-height) flex min-h-svh flex-1 flex-col items-center justify-center overflow-hidden px-3 pt-28 pb-16 text-center md:px-8">
      <Stage />
      <div className="flex w-full max-w-[50rem] flex-col items-center">
        <Suspense fallback={<Title />}>
          <CurrentTitle />
        </Suspense>
        <Link href="/contact" className={buttonVariants({ size: 'lg', className: 'mt-8' })}>
          Contact us
        </Link>
      </div>
    </section>
  )
}
