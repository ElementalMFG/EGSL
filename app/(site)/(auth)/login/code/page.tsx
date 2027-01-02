import type { Metadata } from 'next'
import { io } from 'next/cache'
import { EmailCodeForm } from '@/components/auth/email-form'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { NoEmail } from '@/components/auth/no-email'
import { AuthFrame } from '@/components/shell/auth-frame'
import { askedAddress } from '@/lib/auth/asked-address'
import { emailAsked } from '@/lib/auth/form-state'

export const metadata: Metadata = { title: 'Enter your code' }

// It belongs to the address that this browser asked with.
export const instant = false

/** After an email was asked for (US2). It looks the same for every address (FR-013). */
export default async function LoginCodePage() {
  // What is sealed has an end, so it is looked at with every visit.
  await io()
  const asked = await askedAddress('sign_in')
  if (!asked) return <LeadOn to="/login" />

  return (
    <AuthFrame
      title="Enter your code"
      description={<span className="wrap-anywhere">{emailAsked(asked.email)}</span>}
    >
      <EmailCodeForm stay={asked.stay} help={<SignInHelp />} />
      <NoEmail kind="sign_in" page="/login" asked={asked} />
    </AuthFrame>
  )
}
