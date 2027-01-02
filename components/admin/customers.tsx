'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { ActionForm, Outcome, SubmitButton } from '@/components/auth/action-form'
import { TextField } from '@/components/auth/text-field'
import { buttonVariants } from '@/components/ui/button'
import { changeCustomerEmail, sendResetEmail } from '@/lib/auth/actions'
import { staffSent } from '@/lib/auth/form-state'

type Customer = { id: string; email: string }

/** One press sends this customer the email for a new password. */
export function SendReset({ id, describedBy }: { id: string; /** Whose row it is. */ describedBy: string }) {
  const [state, action, pending] = useActionState(sendResetEmail, {})
  return (
    <ActionForm action={action} state={state} pending={pending} className="gap-2">
      <input type="hidden" name="user" value={id} />
      <SubmitButton
        size="default"
        variant="outline"
        pending={pending}
        busy="Sending"
        aria-describedby={describedBy}
        className="h-auto min-h-11 max-w-full self-start py-1 whitespace-normal md:h-auto"
      >
        Send reset email
      </SubmitButton>
      <Outcome>{state.sent && staffSent(state.sent)}</Outcome>
    </ActionForm>
  )
}

/** Sends a link to the new address. Nothing changes before its press. */
export function ChangeEmail({
  customer,
  back,
}: {
  customer: Customer
  /** The list without it. */ back: string
}) {
  const [state, action, pending] = useActionState(changeCustomerEmail, {})
  return (
    <ActionForm
      aria-label="Change email"
      action={action}
      state={state}
      pending={pending}
      className="bg-card border-neon-green/30 rounded-md border-2 p-5"
    >
      <input type="hidden" name="user" value={customer.id} />
      <div className="flex flex-col gap-2">
        <h2 className="text-xl wrap-anywhere">New address for {customer.email}</h2>
        <p className="text-muted-foreground max-w-prose">
          We send a link to the new address. When it is pressed, within one hour, the address changes, the old
          one is told, and the customer is signed out everywhere.
        </p>
      </div>
      <div className="max-w-md">
        <TextField
          label="New email"
          name="email"
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.email}
          fault={state.faults?.email}
          autoFocus
        />
      </div>
      <Outcome>{state.sent && staffSent(state.sent)}</Outcome>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={pending} busy="Sending">
          Send confirmation
        </SubmitButton>
        <Link
          href={back}
          scroll={false}
          prefetch={false}
          className={buttonVariants({ variant: 'ghost', size: 'lg' })}
        >
          {state.sent ? 'Close' : 'Cancel'}
        </Link>
      </div>
    </ActionForm>
  )
}
