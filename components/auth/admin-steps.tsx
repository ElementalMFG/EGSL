'use client'

import { useActionState, type ReactNode } from 'react'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CodeField, SetupCodeField } from '@/components/auth/code-field'
import { PasswordField } from '@/components/auth/password-field'
import { RobotCheck } from '@/components/auth/robot-check'
import { giveAdminPassword, giveAppCode, giveSetupCode } from '@/lib/auth/actions'

// The steps of `/login/admin` that have one field. Each is the only thing on its page, so the field has the focus.

type Step = {
  next?: string
  /** Stands below a message that the service is down. */
  help: ReactNode
}

const Next = ({ next }: { next?: string }) => next && <input type="hidden" name="next" value={next} />

export function AdminPasswordForm({
  next,
  help,
  email,
  robotCheck,
}: Step & { email: string; robotCheck: boolean }) {
  const [state, action, pending] = useActionState(giveAdminPassword, { robotCheck })
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <Next next={next} />
      {/* Tells a password manager which password to fill in. The server takes the address from the session. */}
      <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordField label="Password" fault={state.faults?.password} autoFocus />
      <RobotCheck state={state} />
      <SubmitButton pending={pending} busy="Checking">
        Continue
      </SubmitButton>
    </ActionForm>
  )
}

export function SetupCodeForm({ next, help }: Step) {
  const [state, action, pending] = useActionState(giveSetupCode, {})
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <Next next={next} />
      <SetupCodeField
        label="Set-up code"
        name="code"
        fault={state.faults?.code}
        hint="Twelve letters and digits. The code works for one hour, and five wrong tries end it. Then you need a new one."
        autoFocus
      />
      <SubmitButton pending={pending} busy="Checking">
        Continue
      </SubmitButton>
    </ActionForm>
  )
}

export function AppCodeForm({ next, help }: Step) {
  const [state, action, pending] = useActionState(giveAppCode, {})
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <Next next={next} />
      <CodeField
        label="App code"
        name="code"
        fault={state.faults?.code}
        hint="Six digits. Either of your two apps will do."
        autoFocus
      />
      <SubmitButton pending={pending} busy="Signing in">
        Sign In
      </SubmitButton>
    </ActionForm>
  )
}
