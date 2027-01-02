import type { Metadata } from 'next'
import { io } from 'next/cache'
import { LinkForm, OldLink, SignInLink } from '@/components/auth/email-form'
import { SignInHelp } from '@/components/auth/help'
import { NewAddressForm } from '@/components/auth/own-links'
import { AuthFrame } from '@/components/shell/auth-frame'
import { openedLink } from '@/lib/auth/email-link'

export const metadata: Metadata = {
  title: 'Your link',
  robots: { index: false },
  // proxy.ts says "no-referrer". Without scripts the browser would then send the form as from nowhere, and Next refuses
  // it. The secret has left the address before this page is shown, and other sites still hear nothing.
  referrer: 'same-origin',
}

// It belongs to the link that this browser opened.
export const instant = false

/**
 * Where the link of an email leads (US2, scenarios 3 and 4). Programs that look into emails open it too, so only the
 * press uses it up. proxy.ts has taken the secret out of the address.
 */
export default async function ConfirmPage() {
  // What is sealed has an end, so it is looked at with every visit.
  await io()
  const link = await openedLink()
  if (!link) {
    return (
      <AuthFrame title="Sign In">
        <OldLink>
          <SignInLink />
        </OldLink>
      </AuthFrame>
    )
  }
  if (link.kind === 'new_address') {
    return (
      <AuthFrame title="Confirm your address">
        <NewAddressForm link={link.link} address={link.newEmail} help={<SignInHelp />} />
      </AuthFrame>
    )
  }
  const isReset = link.kind === 'reset'
  return (
    <AuthFrame title={isReset ? 'Reset Password' : 'Sign In'}>
      <LinkForm link={link.link} isReset={isReset} canSendAgain={link.canSendAgain} help={<SignInHelp />} />
    </AuthFrame>
  )
}
