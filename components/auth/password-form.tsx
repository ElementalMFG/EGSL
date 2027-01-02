'use client'

import { useActionState, useState, type ReactNode } from 'react'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CheckField } from '@/components/auth/check-field'
import { PasswordField } from '@/components/auth/password-field'
import { Divider, type Provider, ProviderButtons } from '@/components/auth/provider-buttons'
import { RobotCheck } from '@/components/auth/robot-check'
import { TextField } from '@/components/auth/text-field'
import { TextLink } from '@/components/auth/text-link'
import { signIn } from '@/lib/auth/actions'
import type { SignInState } from '@/lib/auth/form-state'

/**
 * Every way in, in one form, so "Stay signed in" counts for all: a password or a code by email, for which one field for
 * the address serves, and other accounts.
 */
export function PasswordForm({
  next,
  initial = {},
  providers,
  help,
}: {
  /** The page to return to. Checked again on the server. */
  next?: string
  initial?: SignInState
  /** Those that are set up. */
  providers: readonly Provider[]
  help: ReactNode
}) {
  const [state, action, pending] = useActionState(signIn, initial)
  const [way, setWay] = useState<'password' | 'email' | Provider>('password')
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
          <TextLink href={`/reset-password${query}`}>Forgot password?</TextLink>
        </div>
        <RobotCheck state={state} />
        {/* First, so that the Enter key presses it. */}
        <SubmitButton
          pending={pending}
          busy={way === 'password' ? 'Signing in' : undefined}
          onClick={() => setWay('password')}
        >
          Sign In
        </SubmitButton>
        <Divider>or</Divider>
        <div className="flex flex-col gap-3">
          <SubmitButton
            name="way"
            value="email"
            variant="outline"
            pending={pending}
            busy={way === 'email' ? 'Sending' : undefined}
            onClick={() => setWay('email')}
          >
            Email me a code
          </SubmitButton>
          <ProviderButtons providers={providers} pending={pending} pressed={way} onPress={setWay} />
        </div>
      </ActionForm>
      <p className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-2">
        New here?
        <TextLink href={`/signup${query}`}>Create an account</TextLink>
      </p>
    </div>
  )
}
