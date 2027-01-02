'use client'

import { useActionState } from 'react'
import { LockIcon } from 'lucide-react'
import { OwnAppCode } from '@/components/auth/account-forms'
import { ActionForm, Outcome, SubmitButton } from '@/components/auth/action-form'
import { NewPasswordField } from '@/components/auth/new-password-field'
import { PasswordField, Username } from '@/components/auth/password-field'
import { TextField } from '@/components/auth/text-field'
import { TextLink } from '@/components/auth/text-link'
import { changePassword, saveName, signOutElsewhere } from '@/lib/auth/actions'

// The forms of the account page.

export function NameForm({
  person,
  name,
}: {
  /** Whose name it is: the id. */ person: string
  name: string
}) {
  const [state, action, pending] = useActionState(saveName, {})
  return (
    <ActionForm
      action={action}
      state={state}
      pending={pending}
      keep={{ name: 'my-name', fields: ['name'], person }}
    >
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
          <LockIcon aria-hidden="true" />
          Change Password
        </SubmitButton>
        <TextLink href="/reset-password?next=/customer">Forgot password?</TextLink>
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
