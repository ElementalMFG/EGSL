import type { Metadata } from 'next'
import { SignInHelp } from '@/components/auth/help'
import { LeadOn } from '@/components/auth/lead-on'
import { PasswordForm } from '@/components/auth/password-form'
import { Notice } from '@/components/blocks/notice'
import { AuthFrame } from '@/components/shell/auth-frame'
import { readAccess } from '@/lib/auth/access'
import { providerSaid, SAYS } from '@/lib/auth/form-state'
import { showsRobotCheck } from '@/lib/auth/robots'
import { pageAfter } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'
import { serverEnv } from '@/lib/env/server'

export const metadata: Metadata = { title: 'Sign In' }

// What it shows depends on who is asking.
export const instant = false

/** Every way in (FR-006). `reason` says why Google or Microsoft signed nobody in. */
export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next, cookies, reason } = await searchParams
  const problem = providerSaid(reason)
  const { access, person } = await readAccess()
  if (person) return <LeadOn to={pageAfter(access, next, clientEnv.NEXT_PUBLIC_SITE_URL)} />

  return (
    <AuthFrame title="Sign In" description="Use your password, or let us email you a code.">
      {cookies === 'blocked' && access === 'none' && (
        <Notice kind="error" title={SAYS.noCookies}>
          Please allow cookies for this website, then try again.
        </Notice>
      )}
      <PasswordForm
        next={typeof next === 'string' ? next : undefined}
        initial={{
          robotCheck: await showsRobotCheck(),
          ...(access === 'down' ? { problem: SAYS.down } : problem ? { problem } : {}),
        }}
        providers={serverEnv.AUTH_PROVIDERS}
        help={<SignInHelp />}
      />
    </AuthFrame>
  )
}
