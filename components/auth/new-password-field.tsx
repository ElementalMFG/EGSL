'use client'

import { useCallback, useState } from 'react'
import { PasswordField } from '@/components/auth/password-field'
import { emptyWhenHidden } from '@/components/auth/text-field'
import { passwordAdvice } from '@/lib/auth/password'

const STEPS = [1, 2, 3]

/** A password that is being chosen, with advice while it is typed. The advice never blocks: the server decides. */
export function NewPasswordField({
  label,
  email,
  fault,
  autoFocus,
}: {
  label: string
  /** The password must not be made from it. */
  email: string
  fault?: string
  autoFocus?: boolean
}) {
  // The advice, never the password itself.
  const [advice, setAdvice] = useState(() => passwordAdvice('', email))
  const field = useCallback(
    (input: HTMLInputElement | null) => {
      const form = input?.form
      const begin = () => setAdvice(passwordAdvice('', email))
      // React empties the field after every answer.
      form?.addEventListener('reset', begin)
      const empty = emptyWhenHidden(input)
      return () => {
        form?.removeEventListener('reset', begin)
        empty()
      }
    },
    [email],
  )

  return (
    <PasswordField
      ref={field}
      label={label}
      autoComplete="new-password"
      autoFocus={autoFocus}
      fault={fault}
      onChange={(event) => setAdvice(passwordAdvice(event.target.value, email))}
      hint={
        <>
          <span aria-hidden="true" className="mb-2 flex gap-1 noscript:hidden">
            {STEPS.map((step) => (
              <span
                key={step}
                className={`h-1 flex-1 rounded-full ${step <= advice.level ? 'bg-brand' : 'bg-border'}`}
              />
            ))}
          </span>
          {advice.text}
        </>
      }
    />
  )
}
