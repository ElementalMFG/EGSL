import type { Metadata } from 'next'
import { io } from 'next/cache'
import Link from 'next/link'
import { ArrowLeftIcon } from 'lucide-react'
import { AskEmailForm, ResetCodeForm, SetPasswordForm } from '@/components/auth/account-forms'
import { EmailAsked } from '@/components/auth/email-asked'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { NoEmail } from '@/components/auth/no-email'
import { AuthFrame } from '@/components/shell/auth-frame'
import { buttonVariants } from '@/components/ui/button'
import { readAccess } from '@/lib/auth/access'
import { addedApps } from '@/lib/auth/added-apps'
import { askedAddress } from '@/lib/auth/asked-address'
import { BLOCKED, sendsNoCookies } from '@/lib/auth/blocked-cookies'
import { SAYS } from '@/lib/auth/form-state'
import { showsRobotCheck } from '@/lib/auth/robots'
import { signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

export const metadata: Metadata = { title: 'Reset Password' }

// What it shows depends on who is asking.
export const instant = false

const TITLE = 'Reset Password'
const LINK = buttonVariants({ variant: 'link', className: 'md:h-11' })

/** A new password (US3): the address, the code from the email, then the password. */
export default async function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  // What is sealed has an end, so it is looked at with every visit.
  await io()
  const { next: given, step } = await searchParams
  const next = typeof given === 'string' ? given : undefined
  const site = clientEnv.NEXT_PUBLIC_SITE_URL
  const { access, person } = await readAccess()

  if (step === 'new' && person) {
    return (
      <AuthFrame
        title="Set New Password"
        // On a shared computer it could be the account of somebody else.
        description={
          <>
            New password for <span className="text-foreground wrap-anywhere">{person.email}</span>. When you
            save it, all your other devices are signed out.
          </>
        }
      >
        <SetPasswordForm
          person={person}
          next={next}
          // Without an answer the field comes as soon as the server asks for it.
          hasApps={((await addedApps()) ?? 0) > 0}
          help={<SignInHelp />}
        />
        {/* Without /customer, which would fill in who is signed in by then. It is where they end up anyway. */}
        <Link
          href={signInAddress('/reset-password', next === '/customer' ? null : (next ?? null), site)}
          prefetch={false}
          className={LINK}
        >
          Ask for a new email
        </Link>
      </AuthFrame>
    )
  }

  if (step === 'code') {
    const asked = await askedAddress('reset')
    if (asked) {
      return (
        <AuthFrame title="Check Your Email" description={<EmailAsked address={asked.email} />}>
          <ResetCodeForm help={<SignInHelp />} />
          <NoEmail kind="reset" page="/reset-password" asked={asked} />
        </AuthFrame>
      )
    }
    if (await sendsNoCookies()) return <LeadOn to={BLOCKED} />
  }

  return (
    <AuthFrame
      title={TITLE}
      description="We email you a code and a link for a new password. They are valid for one hour."
    >
      <AskEmailForm
        kind="reset"
        next={next}
        initial={{
          // Who comes from their account page need not type it. Otherwise it could be somebody else who is signed in
          // here: then the email would go to them.
          email: next === '/customer' ? person?.email : undefined,
          robotCheck: await showsRobotCheck(),
          ...(access === 'down' ? { problem: SAYS.down } : {}),
        }}
        help={<SignInHelp />}
      />
      {person ? (
        <Link href="/customer" prefetch={false} className={LINK}>
          Back to my account
        </Link>
      ) : (
        <Link href={signInAddress('/login', next ?? null, site)} prefetch={false} className={LINK}>
          <ArrowLeftIcon aria-hidden="true" />
          Back to Sign In
        </Link>
      )}
    </AuthFrame>
  )
}
