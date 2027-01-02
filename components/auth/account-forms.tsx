'use client'

import { useActionState, type ReactNode } from 'react'
import { LockIcon, MailIcon } from 'lucide-react'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CheckField } from '@/components/auth/check-field'
import { CodeField } from '@/components/auth/code-field'
import { NewPasswordField } from '@/components/auth/new-password-field'
import { Username } from '@/components/auth/password-field'
import { RobotCheck } from '@/components/auth/robot-check'
import { TextField } from '@/components/auth/text-field'
import { askToReset, askToSignUp, giveResetCode, register, setNewPassword } from '@/lib/auth/actions'
import type { AskEmailState } from '@/lib/auth/form-state'

// The forms of /signup and /reset-password.

type Help = {
  /** Stands below a message that belongs to no field. */
  help: ReactNode
}

/** The first part of both: the address that gets an email. */
export function AskEmailForm({
  kind,
  next,
  initial,
  help,
}: Help & { kind: 'sign_up' | 'reset'; next?: string; initial: AskEmailState }) {
  const isReset = kind === 'reset'
  const [state, action, pending] = useActionState(isReset ? askToReset : askToSignUp, initial)
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      {next && <input type="hidden" name="next" value={next} />}
      <TextField
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.email}
        fault={state.faults?.email}
      />
      <RobotCheck state={state} />
      <SubmitButton pending={pending} busy="Sending">
        {isReset ? (
          <>
            <MailIcon aria-hidden="true" />
            Send Reset Link
          </>
        ) : (
          'Continue'
        )}
      </SubmitButton>
    </ActionForm>
  )
}

const EmailCode = ({ fault }: { fault?: string }) => (
  <CodeField label="Code" name="code" fault={fault} hint="Eight digits, from the newest email." autoFocus />
)

/** The second part of registering, in one press. */
export function RegisterForm({ email, help }: Help & { email: string }) {
  const [state, action, pending] = useActionState(register, {})
  const { faults } = state
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <Username email={email} />
      <EmailCode fault={faults?.code} />
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        defaultValue={state.name}
        fault={faults?.name}
      />
      <NewPasswordField label="Password" email={email} fault={faults?.password} />
      <TextField
        label="Phone (optional)"
        name="phone"
        type="tel"
        autoComplete="tel"
        required={false}
        defaultValue={state.phone}
        fault={faults?.phone}
      />
      <TextField
        label="Company (optional)"
        name="company"
        autoComplete="organization"
        required={false}
        defaultValue={state.company}
        fault={faults?.company}
      />
      <div className="-my-2">
        <CheckField label="Send me news by email" name="news" checked={state.news} />
      </div>
      <p className="text-muted-foreground text-sm text-pretty">
        Our privacy notice: we never sell or rent your details, and we share them only to do what you asked
        for.
      </p>
      <SubmitButton pending={pending} busy="Creating your account">
        Create Account
      </SubmitButton>
    </ActionForm>
  )
}

/** The second part of a new password. */
export function ResetCodeForm({ help }: Help) {
  const [state, action, pending] = useActionState(giveResetCode, {})
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <EmailCode fault={state.faults?.code} />
      <SubmitButton pending={pending} busy="Checking">
        Continue
      </SubmitButton>
    </ActionForm>
  )
}

/** Only admins have code apps, and give a code from one of them for a new password. */
export const OwnAppCode = ({ fault }: { fault?: string }) => (
  <CodeField label="App code" name="appCode" fault={fault} hint="Six digits, from your code app." />
)

/** The last part of it. */
export function SetPasswordForm({
  person: { id, email },
  next,
  hasApps,
  help,
}: Help & { person: { id: string; email: string }; next?: string; hasApps: boolean }) {
  const [state, action, pending] = useActionState(setNewPassword, {})
  const { faults } = state
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      {next && <input type="hidden" name="next" value={next} />}
      {/* An old tab can name somebody who has signed out. */}
      <input type="hidden" name="person" value={id} />
      <Username email={email} />
      <NewPasswordField label="New Password" email={email} fault={faults?.password} autoFocus />
      {(hasApps || faults?.appCode) && <OwnAppCode fault={faults?.appCode} />}
      <SubmitButton pending={pending} busy="Saving">
        <LockIcon aria-hidden="true" />
        Update Password
      </SubmitButton>
    </ActionForm>
  )
}
