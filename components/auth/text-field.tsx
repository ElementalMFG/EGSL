'use client'

import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from 'cn'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

export type TextFieldProps = Omit<
  ComponentProps<typeof Input>,
  'id' | 'aria-invalid' | 'aria-describedby'
> & {
  label: string
  hint?: ReactNode
  /** What is wrong, in plain words. */
  fault?: string
  /** Stands on the right inside the field. */
  end?: ReactNode
}

/** A labelled field with its hint and its fault, both tied to it. */
export function TextField({ label, hint, fault, end, className, ...props }: TextFieldProps) {
  const id = useId()
  const describedBy = [fault && `${id}-fault`, hint && `${id}-hint`].filter(Boolean).join(' ')

  return (
    <Field data-invalid={fault ? true : undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="relative">
        <Input
          id={id}
          required
          aria-invalid={fault ? true : undefined}
          aria-describedby={describedBy || undefined}
          className={cn('md:h-11', end && 'pr-12', className)}
          {...props}
        />
        {end}
      </div>
      {fault && <FieldError id={`${id}-fault`}>{fault}</FieldError>}
      {hint && <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>}
    </Field>
  )
}

/** For secrets. Next.js keeps the last pages in the browser, hidden, and nothing typed may stay there (research R14). */
export function emptyWhenHidden(input: HTMLInputElement | null) {
  const empty = () => {
    if (input) input.value = ''
  }
  window.addEventListener('pagehide', empty)
  return () => {
    window.removeEventListener('pagehide', empty)
    empty()
  }
}
