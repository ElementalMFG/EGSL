'use client'

import { useActionState, type ReactNode } from 'react'
import Link from 'next/link'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CheckField } from '@/components/auth/check-field'
import { PasswordField } from '@/components/auth/password-field'
import { TextField } from '@/components/auth/text-field'
import { signIn } from '@/lib/auth/actions'
import type { SignInState } from '@/lib/auth/form-state'

const LINK = 'text-brand hover:text-foreground inline-flex min-h-11 items-center underline underline-offset-4'

/** Email and password, the part of `/login` that admins and customers share. */
export function PasswordForm({
  next,
  initial = {},
  help,
}: {
  /** The page to return to. Checked again on the server. */
  next?: string
  initial?: SignInState
  help: ReactNode
}) {
  const [state, action, pending] = useActionState(signIn, initial)
  const query = next ? `?${new URLSearchParams({ next })}` : ''

  return (
    <div className="flex flex-col gap-4">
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
        <PasswordField label="Password" fault={state.faults?.password} />
        <div className="-my-2 flex flex-wrap items-center justify-between gap-x-4">
          <CheckField label="Stay signed in" name="stay" checked={state.stay} />
          <Link href={`/reset-password${query}`} prefetch={false} className={LINK}>
            Forgot password?
          </Link>
        </div>
        <SubmitButton pending={pending} busy="Signing in">
          Sign In
        </SubmitButton>
      </ActionForm>
      <p className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-2">
        New here?
        <Link href={`/signup${query}`} prefetch={false} className={LINK}>
          Create an account
        </Link>
      </p>
    </div>
  )
}
