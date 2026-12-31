import { Suspense, type ReactNode } from 'react'
import type { Metadata } from 'next'
import { MailIcon, PhoneIcon, type LucideIcon } from 'lucide-react'
import { EmailLink, PhoneLink, ProfileLink, socialProfiles } from '@/components/blocks/contact-links'
import { Skeleton } from '@/components/ui/skeleton'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Contact' }

const GRID = 'grid gap-6 md:grid-cols-2'
const LINK = 'inline-flex min-h-11 items-center text-xl'

function Detail({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <section className="card-glow flex flex-col items-start gap-4 rounded-md p-6 md:p-8">
      <Icon aria-hidden="true" className="text-brand size-7" />
      <h2 className="text-2xl">{title}</h2>
      {children}
    </section>
  )
}

async function Details() {
  const result = await readPublicSettings()
  if (!result.ok) {
    return (
      <p className="text-center text-lg">
        Our contact details cannot be shown right now. Please try again in a few minutes.
      </p>
    )
  }

  const { phone, email } = result.settings
  const profiles = socialProfiles(result.settings)
  return (
    <>
      <div className={GRID}>
        <Detail icon={PhoneIcon} title="Phone">
          <PhoneLink phone={phone} className={LINK} />
        </Detail>
        <Detail icon={MailIcon} title="Email">
          <EmailLink email={email} className={LINK} />
        </Detail>
      </div>
      {profiles.length > 0 && (
        <ul className="flex flex-wrap justify-center gap-x-8">
          {profiles.map((profile) => (
            <li key={profile.label}>
              <ProfileLink {...profile} className="min-h-11 text-lg" />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** The contact details (FR-004). 005 adds the inquiry form. */
export default function ContactPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-10 px-4 py-20 md:px-8 md:py-28">
      <h1 className="heading-gradient text-center">Contact us</h1>
      <Suspense
        fallback={
          <div className={GRID}>
            <Skeleton className="h-48 rounded-md" />
            <Skeleton className="h-48 rounded-md" />
          </div>
        }
      >
        <Details />
      </Suspense>
    </div>
  )
}
