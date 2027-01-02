import type { Metadata } from 'next'
import { io } from 'next/cache'
import Link from 'next/link'
import { AskEmailForm, RegisterForm } from '@/components/auth/account-forms'
import { EmailAsked } from '@/components/auth/email-asked'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { NoEmail } from '@/components/auth/no-email'
import { ProviderForm } from '@/components/auth/provider-buttons'
import { TextLink } from '@/components/auth/text-link'
import { Notice } from '@/components/blocks/notice'
import { AuthFrame } from '@/components/shell/auth-frame'
import { buttonVariants } from '@/components/ui/button'
import { readAccess } from '@/lib/auth/access'
import { askedAddress } from '@/lib/auth/asked-address'
import { BLOCKED, sendsNoCookies } from '@/lib/auth/blocked-cookies'
import { SAYS } from '@/lib/auth/form-state'
import { showsRobotCheck } from '@/lib/auth/robots'
import { pageAfter, signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'
import { serverEnv } from '@/lib/env/server'

export const metadata: Metadata = { title: 'Create Account' }

// What it shows depends on who is asking.
export const instant = false

const TITLE = 'Create Account'

/** Registering (US3): the address, then the code from the email with a name and a password. */
export default async function SignUpPage({ searchParams }: PageProps<'/signup'>) {
  // What is sealed has an end, so it is looked at with every visit.
  await io()
  const { next: given, step } = await searchParams
  const next = typeof given === 'string' ? given : undefined
  const site = clientEnv.NEXT_PUBLIC_SITE_URL
  const { access, person } = await readAccess()
  if (person) {
    const onward = pageAfter(access, next, site)
    if (step !== 'known') return <LeadOn to={onward} />
    return (
      <AuthFrame
        title="Welcome back"
        description={
          <>
            You are signed in as <span className="text-foreground wrap-anywhere">{person.email}</span>.
          </>
        }
      >
        <Notice kind="info" title={SAYS.hadAccount} />
        <Link href={onward} className={buttonVariants({ size: 'lg' })}>
          Continue
        </Link>
      </AuthFrame>
    )
  }

  if (step === 'code') {
    const asked = await askedAddress('sign_up')
    if (asked) {
      return (
        <AuthFrame title={TITLE} description={<EmailAsked address={asked.email} />}>
          <RegisterForm email={asked.email} help={<SignInHelp />} />
          <NoEmail kind="sign_up" page="/signup" asked={asked} />
        </AuthFrame>
      )
    }
    if (await sendsNoCookies()) return <LeadOn to={BLOCKED} />
  }

  return (
    <AuthFrame
      title={TITLE}
      description="An account keeps your details for next time, but you can also book without one."
    >
      <AskEmailForm
        kind="sign_up"
        next={next}
        initial={{
          robotCheck: await showsRobotCheck(),
          ...(access === 'down' ? { problem: SAYS.down } : {}),
        }}
        help={<SignInHelp />}
      />
      <ProviderForm providers={serverEnv.AUTH_PROVIDERS} next={next} help={<SignInHelp />} />
      <p className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-2">
        Already have an account?
        <TextLink href={signInAddress('/login', next ?? null, site)}>Sign In</TextLink>
      </p>
    </AuthFrame>
  )
}
