import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { SignInHelp } from '@/components/auth/help'
import { PasswordForm } from '@/components/auth/password-form'
import { AuthFrame } from '@/components/shell/auth-frame'
import { readAccess } from '@/lib/auth/access'
import { SAYS } from '@/lib/auth/form-state'
import { pageAfter } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

export const metadata: Metadata = { title: 'Sign In' }

// What it shows depends on who is asking.
export const instant = false

/** Every way in (FR-006). The email link, Google and Microsoft join the password here. */
export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const { next } = await searchParams
  const { access, person } = await readAccess()
  if (person) redirect(pageAfter(access, next, clientEnv.NEXT_PUBLIC_SITE_URL))

  return (
    <AuthFrame title="Sign In" description="Use your email address and your password.">
      <PasswordForm
        next={typeof next === 'string' ? next : undefined}
        initial={access === 'down' ? { problem: SAYS.down } : {}}
        help={<SignInHelp />}
      />
    </AuthFrame>
  )
}
