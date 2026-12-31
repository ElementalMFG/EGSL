import { useId } from 'react'
import { ArrowRightIcon, PhoneIcon } from 'lucide-react'
import Link from 'next/link'
import { PhoneLink } from '@/components/blocks/contact-links'
import { buttonVariants } from '@/components/ui/button'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/** The "get in touch" panel that ends a page, below a line of light. */
export function ContactBand({ title, settings: result }: { title: string; settings: PublicSettingsResult }) {
  const id = useId()

  return (
    <section aria-labelledby={id}>
      <div className="divider-glow" />
      <div className="mx-auto w-full max-w-[87.5rem] px-4 py-19 md:px-8">
        <div className="tint-panel shadow-card flex flex-col items-center gap-8 rounded-md px-4 py-12 text-center md:px-12 md:py-16">
          <h2 id={id}>{title}</h2>
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <Link href="/contact" className={buttonVariants({ size: 'lg' })}>
              Contact us <ArrowRightIcon aria-hidden="true" />
            </Link>
            {result.ok && (
              <PhoneLink
                phone={result.settings.phone}
                className={buttonVariants({ variant: 'outline', size: 'lg' })}
              >
                <PhoneIcon aria-hidden="true" /> {result.settings.phone}
              </PhoneLink>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
