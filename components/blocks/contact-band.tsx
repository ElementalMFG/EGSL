import { useId } from 'react'
import { PhoneIcon } from 'lucide-react'
import Link from 'next/link'
import { PhoneLink } from '@/components/blocks/contact-links'
import { SectionHeading } from '@/components/blocks/section-heading'
import { buttonVariants } from '@/components/ui/button'
import type { PublicSettingsResult } from '@/lib/settings/public-settings'

/** The "get in touch" band that ends a page. Give it the full width: its light fades out at the sides. */
export function ContactBand({ title, settings: result }: { title: string; settings: PublicSettingsResult }) {
  const id = useId()

  return (
    <section aria-labelledby={id} className="section-glow">
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-4 py-24 md:px-8 md:py-32">
        <SectionHeading id={id} title={title} className="items-center text-center" />
        <div className="flex flex-col items-center gap-4 sm:flex-row">
          <Link href="/contact" className={buttonVariants({ size: 'lg' })}>
            Contact us
          </Link>
          {result.ok && (
            <PhoneLink
              phone={result.settings.phone}
              className={buttonVariants({ variant: 'outline', size: 'lg' })}
            >
              <PhoneIcon aria-hidden="true" className="text-brand" /> {result.settings.phone}
            </PhoneLink>
          )}
        </div>
      </div>
    </section>
  )
}
