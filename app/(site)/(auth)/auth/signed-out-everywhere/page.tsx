import type { Metadata } from 'next'
import { io } from 'next/cache'
import { SignInHelp } from '@/components/auth/help'
import { OldSignOutLink, SignOutEverywhereForm } from '@/components/auth/own-links'
import { AuthFrame } from '@/components/shell/auth-frame'
import { signOutPerson } from '@/lib/auth/email-link'

export const metadata: Metadata = {
  title: 'Sign out everywhere',
  robots: { index: false },
  // The address holds the link. Other websites hear nothing of it, and a form without scripts still says whence it comes.
  referrer: 'same-origin',
}

// It belongs to the link in the address.
export const instant = false

/**
 * Behind the link in the emails about a new device and a changed password (US6 scenario 3, research R14). Programs
 * that look into emails open it too, so only the press signs out.
 */
export default async function SignedOutEverywherePage({
  searchParams,
}: PageProps<'/auth/signed-out-everywhere'>) {
  // What is sealed has an end, so it is looked at with every visit.
  await io()
  const { token } = await searchParams
  if (typeof token !== 'string' || !signOutPerson(token)) {
    return (
      <AuthFrame title="Sign out everywhere">
        <OldSignOutLink />
      </AuthFrame>
    )
  }
  return (
    <AuthFrame
      title="Sign out everywhere"
      description="Was it not you? One press signs out your account on all devices. Then you set a new password."
    >
      <SignOutEverywhereForm token={token} help={<SignInHelp />} />
    </AuthFrame>
  )
}
