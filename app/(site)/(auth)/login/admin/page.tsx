import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { AddAppForm } from '@/components/auth/add-app-form'
import { AdminPasswordForm, AppCodeForm, SetupCodeForm } from '@/components/auth/admin-steps'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { NewEachVisit } from '@/components/auth/new-each-visit'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { Notice } from '@/components/blocks/notice'
import { StepIndicator } from '@/components/blocks/step-indicator'
import { AuthFrame } from '@/components/shell/auth-frame'
import { Button } from '@/components/ui/button'
import { readAccess } from '@/lib/auth/access'
import { addedApps } from '@/lib/auth/added-apps'
import { showsRobotCheck } from '@/lib/auth/robots'
import { SAYS } from '@/lib/auth/form-state'
import { pageAfter, signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

export const metadata: Metadata = { title: 'Admin sign-in' }

// What it shows depends on who is asking.
export const instant = false

const SETUP = ['Set-up code', 'First app', 'Second app']

/** What an admin still has to do, always the one next step (US1). */
export default async function AdminLoginPage({ searchParams }: PageProps<'/login/admin'>) {
  const params = await searchParams
  const next = typeof params.next === 'string' ? params.next : undefined
  const { access, person } = await readAccess()
  const site = clientEnv.NEXT_PUBLIC_SITE_URL
  // That page also says when the service is down.
  if (!person) return <LeadOn to={signInAddress('/login', next ?? null, site)} />
  if (access === 'customer' || access === 'admin') return <LeadOn to={pageAfter(access, next, site)} />

  const step = { next, help: <SignInHelp /> }
  const show = (title: string, description: ReactNode, children: ReactNode, setup?: number) => (
    <AuthFrame title={title} description={description}>
      {setup && <StepIndicator label="Steps of your set-up" steps={SETUP} current={setup} />}
      {children}
      <SignOutForm className="text-muted-foreground border-border flex flex-col items-center border-t pt-4 text-center">
        {next && <input type="hidden" name="next" value={next} />}
        <p>
          Signed in as <span className="text-foreground">{person.email}</span>
        </p>
        <Button type="submit" variant="link" className="md:h-11">
          Use another account
        </Button>
      </SignOutForm>
    </AuthFrame>
  )

  if (access === 'admin_password') {
    return show(
      'Enter your password',
      'To open the admin area, please give your password. Your app code comes next.',
      <AdminPasswordForm {...step} email={person.email} robotCheck={await showsRobotCheck()} />,
    )
  }
  if (access === 'admin_setup_code') {
    return show(
      'Enter your set-up code',
      'You get this code in person or by phone from the admin who added you. After it you set up two code apps, and then you are in.',
      <SetupCodeForm {...step} />,
      1,
    )
  }
  if (access === 'admin_code') {
    return show(
      'Enter your app code',
      'Open the code app on your phone and type the code it shows now.',
      <>
        <AppCodeForm {...step} />
        <p className="text-muted-foreground text-pretty">
          Lost a device? Use the app on your other one. Lost both? Ask another admin to reset your code apps.
        </p>
      </>,
    )
  }

  const count = await addedApps()
  if (count === null) {
    return show(
      'Add your code apps',
      undefined,
      <Notice kind="error" title={SAYS.down}>
        {step.help}
      </Notice>,
    )
  }
  const isFirst = count === 0
  return show(
    isFirst ? 'Add your first code app' : 'Add your second code app',
    isFirst
      ? 'A code app shows a new code every 30 seconds, for example Google Authenticator, Microsoft Authenticator or 1Password. You need two, on two devices: if you lose one, the other still lets you in.'
      : 'One app is ready. Now take another device, for example a tablet or a second phone, and open a code app there. If you lose the first device, this one lets you in.',
    // A new form for the second app, with nothing left of the first.
    <NewEachVisit key={count}>
      <AddAppForm {...step} setup={isFirst ? 'first' : 'second'} />
    </NewEachVisit>,
    isFirst ? 2 : 3,
  )
}
