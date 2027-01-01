import type { Metadata } from 'next'
import { io } from 'next/cache'
import Link from 'next/link'
import { EmailCodeForm, SendAgain } from '@/components/auth/email-form'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { AuthFrame } from '@/components/shell/auth-frame'
import { buttonVariants } from '@/components/ui/button'
import { askedAddress, waitOf } from '@/lib/auth/asked-address'
import { emailAsked } from '@/lib/auth/form-state'
import { signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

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
      <div className="border-border flex flex-col gap-3 border-t pt-6">
        <p className="text-muted-foreground text-center">No email? It can also be in your spam folder.</p>
        <SendAgain asked={asked.at} wait={waitOf(asked)} />
        <Link
          href={signInAddress('/login', asked.next, clientEnv.NEXT_PUBLIC_SITE_URL)}
          prefetch={false}
          className={buttonVariants({ variant: 'link', className: 'md:h-11' })}
        >
          Use another address
        </Link>
        <div className="text-muted-foreground">
          <SignInHelp />
        </div>
      </div>
    </AuthFrame>
  )
}
