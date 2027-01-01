'use client'

import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { cn } from 'cn'
import { Loader2Icon } from 'lucide-react'
import { Notice } from '@/components/blocks/notice'
import { Button } from '@/components/ui/button'
import type { FormState } from '@/lib/auth/form-state'

/**
 * A form that a Server Action answers, with `useActionState`, so it also works without scripts. It says itself what
 * is wrong (FR-027), cannot be sent twice, and puts the focus on the first field that is not right.
 */
export function ActionForm({
  state,
  pending,
  help,
  className,
  children,
  ...props
}: Omit<ComponentProps<'form'>, 'noValidate' | 'onSubmit'> & {
  state: FormState
  pending: boolean
  /** Stands below `state.problem`: whom to ask. */
  help?: ReactNode
}) {
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  return (
    <form
      ref={form}
      noValidate
      aria-busy={pending}
      onSubmit={(event) => {
        if (pending) event.preventDefault()
      }}
      className={cn('flex flex-col gap-5', className)}
      {...props}
    >
      {state.problem && (
        <Notice kind="error" title={state.problem}>
          {help}
        </Notice>
      )}
      {children}
    </form>
  )
}

/** The button that sends the form. While the form is on its way it says so, and keeps the focus. */
export function SubmitButton({
  pending,
  busy,
  children,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean; /** What it says meanwhile. */ busy: string }) {
  return (
    <Button type="submit" size="lg" aria-disabled={pending || undefined} {...props}>
      {pending && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
      {pending ? busy : children}
    </Button>
  )
}
