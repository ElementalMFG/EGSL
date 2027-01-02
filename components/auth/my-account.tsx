'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { CircleCheckIcon } from 'lucide-react'
import { OwnAppCode, Username } from '@/components/auth/account-forms'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { NewPasswordField } from '@/components/auth/new-password-field'
import { PasswordField } from '@/components/auth/password-field'
import { TextField } from '@/components/auth/text-field'
import { changePassword, saveName, signOutElsewhere } from '@/lib/auth/actions'

// The forms of the account page.

/** What came of a form. Always there, or a screen reader would not say what comes into it (WCAG 4.1.3). */
export const Outcome = ({ children }: { children?: string | false }) => (
  <p role="status" className="text-success flex items-start gap-2 font-medium empty:absolute">
    {children && (
      <>
        <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span className="min-w-0 wrap-anywhere">{children}</span>
      </>
    )}
  </p>
)

export function NameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(saveName, {})
  return (
    <ActionForm action={action} state={state} pending={pending} keep={{ name: 'my-name', fields: ['name'] }}>
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        defaultValue={state.name ?? name}
        fault={state.faults?.name}
      />
      <Outcome>{state.saved && 'Your name is saved.'}</Outcome>
      <SubmitButton pending={pending} busy="Saving" className="self-start">
        Save
      </SubmitButton>
    </ActionForm>
  )
}

export function ChangePasswordForm({ email, hasApps }: { email: string; hasApps: boolean }) {
  const [state, action, pending] = useActionState(changePassword, {})
  const { faults } = state
  return (
    <ActionForm action={action} state={state} pending={pending}>
      <Username email={email} />
      <PasswordField label="Current Password" name="current" fault={faults?.current} />
      <NewPasswordField label="New Password" email={email} fault={faults?.password} />
      {(hasApps || faults?.appCode) && <OwnAppCode fault={faults?.appCode} />}
      <Outcome>{state.done && 'Your password was changed. All other devices were signed out.'}</Outcome>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <SubmitButton variant="outline" pending={pending} busy="Saving">
          Change Password
        </SubmitButton>
        <Link
          href="/reset-password?next=/customer"
          prefetch={false}
          className="text-brand hover:text-foreground inline-flex min-h-11 items-center underline underline-offset-4"
        >
          Forgot password?
        </Link>
      </div>
    </ActionForm>
  )
}

export function SignOutElsewhere() {
  const [state, action, pending] = useActionState(signOutElsewhere, {})
  return (
    <ActionForm action={action} state={state} pending={pending}>
      <Outcome>{state.done && 'All other devices were signed out.'}</Outcome>
      <SubmitButton variant="outline" pending={pending} busy="Signing out" className="self-start">
        Sign out everywhere else
      </SubmitButton>
    </ActionForm>
  )
}
