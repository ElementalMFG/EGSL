'use client'

import { cn } from 'cn'
import { emptyWhenHidden, TextField, type TextFieldProps } from '@/components/auth/text-field'

/** A code of digits. Spaces may be typed or pasted; the server takes them out. */
export function CodeField({ className, ...props }: Omit<TextFieldProps, 'type' | 'inputMode'>) {
  return (
    <TextField
      ref={emptyWhenHidden}
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      spellCheck={false}
      className={cn('text-lg tracking-widest tabular-nums', className)}
      {...props}
    />
  )
}

/** The set-up code of an admin: letters and digits, in any case, with or without hyphens. */
export function SetupCodeField({ className, ...props }: Omit<TextFieldProps, 'type'>) {
  return (
    <TextField
      ref={emptyWhenHidden}
      type="text"
      autoComplete="off"
      autoCapitalize="characters"
      autoCorrect="off"
      spellCheck={false}
      className={cn('text-lg tracking-widest uppercase', className)}
      {...props}
    />
  )
}

/** In groups of four, as somebody reads it out or types it. */
export const inGroups = (code: string) => (code.match(/.{1,4}/g) ?? []).join(' ')
