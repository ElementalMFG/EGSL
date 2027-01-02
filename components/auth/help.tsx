import { EmailLink, PhoneLink } from '@/components/blocks/contact-links'
import { readPublicSettings } from '@/lib/settings/public-settings'

/** Whom to ask when signing in does not work. */
export async function SignInHelp() {
  const result = await readPublicSettings()
  if (!result.ok) return <p>If you need us now, please come back to our contact page a little later.</p>
  const { phone, email } = result.settings
  return (
    <div className="flex flex-col gap-1">
      <p>If you need us now:</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <PhoneLink phone={phone} className="inline-flex min-h-11 items-center" />
        <EmailLink email={email} className="inline-flex min-h-11 items-center" />
      </p>
    </div>
  )
}
