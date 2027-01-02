'use client'

import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import { cn } from 'cn'
import { CircleCheckIcon, Loader2Icon } from 'lucide-react'
import { Notice } from '@/components/blocks/notice'
import { Button } from '@/components/ui/button'
import type { FormState } from '@/lib/auth/form-state'
import { dropKept, keepTyped, putBack } from '@/lib/auth/keep-form'

/**
 * A form that a Server Action answers, with `useActionState`, so it also works without scripts. It says itself what
 * is wrong (FR-027), cannot be sent twice, and puts the focus on the first field that is not right.
 */
export function ActionForm({
  state,
  pending,
  help,
  keep,
  className,
  children,
  ...props
}: Omit<ComponentProps<'form'>, 'noValidate' | 'onSubmit'> & {
  state: FormState
  pending: boolean
  /** Stands below `state.problem`: whom to ask. */
  help?: ReactNode
  /** What is typed there again when the session had ended, and the person comes back after signing in. */
  keep?: {
    /** Stands for this form on the whole site. */ name: string
    fields: readonly string[]
    /** The id of who is signed in: nobody else gets it back. */ person: string
  }
}) {
  const form = useRef<HTMLFormElement>(null)
  const unanswered = useRef(state)
  const name = keep?.name
  const fields = keep?.fields.join()
  const person = keep?.person
  useEffect(() => {
    if (!name || !fields || !form.current) return
    if (state === unanswered.current) putBack(name, fields.split(','), form.current, person)
    else dropKept(name)
  }, [state, name, fields, person])
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [state])

  return (
    <form
      ref={form}
      noValidate
      aria-busy={pending}
      onSubmit={(event) => {
        if (pending) return event.preventDefault()
        if (keep) keepTyped(keep.name, keep.fields, event.currentTarget, keep.person)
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

/** What came of a form. Always there, or a screen reader would not say what comes into it (WCAG 4.1.3). */
export const Outcome = ({ children }: { children?: string | false }) => (
  <p role="status" className="text-success flex items-start gap-2 font-medium empty:absolute">
    {children && (
      <>
        <CircleCheckIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span className="min-w-0 wrap-anywhere">{children}</span>
      </>
    )}
  </p>
)

/**
 * The button that sends the form. While the form is on its way it says so, and keeps the focus. Of two buttons only
 * the one that was pressed has something to say.
 */
export function SubmitButton({
  pending,
  busy,
  children,
  ...props
}: ComponentProps<typeof Button> & { pending: boolean; /** What it says meanwhile. */ busy?: string }) {
  return (
    <Button type="submit" size="lg" aria-disabled={pending || undefined} {...props}>
      {pending && busy && <Loader2Icon aria-hidden="true" className="motion-safe:animate-spin" />}
      {(pending && busy) || children}
    </Button>
  )
}
