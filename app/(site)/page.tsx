import { Suspense } from 'react'
import Link from 'next/link'
import { Wordmark } from '@/components/blocks/wordmark'
import { buttonVariants } from '@/components/ui/button'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import { readPublicSettings } from '@/lib/settings/public-settings'

// At most 800 pixels wide: the logo's real size on a screen with two dots to a pixel.
const LOGO_SIZES = '(min-width: 864px) 800px, 94vw'

function Title({ name = CONFIRMED_NAME, tagline = CONFIRMED_TAGLINE }: { name?: string; tagline?: string }) {
  return (
    <>
      <h1 className="w-full">
        <Wordmark alt={name} sizes={LOGO_SIZES} preload className="h-auto w-full" />
      </h1>
      <p className="mt-8 max-w-xl text-xl text-balance md:text-2xl">{tagline}</p>
    </>
  )
}

async function CurrentTitle() {
  const result = await readPublicSettings()
  return result.ok ? <Title name={result.settings.name} tagline={result.settings.tagline} /> : <Title />
}

/** A simple branded page until T049 builds the original one (FR-017). */
export default function HomePage() {
  return (
    <section className="flex flex-1 flex-col items-center justify-center px-3 py-16 text-center md:px-8">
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
