'use client'

import { useState } from 'react'
import { EyeIcon, EyeOffIcon } from 'lucide-react'
import { emptyWhenHidden, TextField, type TextFieldProps } from '@/components/auth/text-field'

/** Tells a password manager whose password it keeps. The server takes the address from elsewhere. */
export const Username = ({ email }: { email: string }) => (
  <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
)

/** A password, typed once, that can be shown. */
export function PasswordField({
  autoComplete = 'current-password',
  ...props
}: Omit<TextFieldProps, 'type' | 'end' | 'autoComplete'> & {
  autoComplete?: 'current-password' | 'new-password'
}) {
  const [shown, setShown] = useState(false)
  const Icon = shown ? EyeOffIcon : EyeIcon

  return (
    <TextField
      ref={emptyWhenHidden}
      name="password"
      type={shown ? 'text' : 'password'}
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      // Edge draws an eye of its own.
      className="[&::-ms-reveal]:hidden"
      end={
        // Without scripts it could do nothing.
        <button
          type="button"
          aria-pressed={shown}
          aria-label="Show password"
          onClick={() => setShown(!shown)}
          className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-sm -outline-offset-2 noscript:hidden"
        >
          <Icon aria-hidden="true" className="size-5" />
        </button>
      }
      {...props}
    />
  )
}
