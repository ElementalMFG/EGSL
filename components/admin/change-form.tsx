'use client'

import type { ComponentProps, ReactNode } from 'react'
import Link from 'next/link'
import { useIsPending, useTellPending } from '@/components/admin/newest-change'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CodeField } from '@/components/auth/code-field'
import { buttonVariants } from '@/components/ui/button'
import type { FormState } from '@/lib/auth/form-state'

const TEAM = '/admin/team'

/** A link to another question, or to none. It waits while a change is on its way. */
function QuestionLink({ onClick, ...props }: Omit<ComponentProps<typeof Link>, 'scroll' | 'prefetch'>) {
  const pending = useIsPending()
  return (
    <Link
      scroll={false}
      prefetch={false}
      aria-disabled={pending || undefined}
      data-disabled={pending || undefined}
      onClick={(event) => (pending ? event.preventDefault() : onClick?.(event))}
      {...props}
    />
  )
}

/** Opens the question about one change, in the same place. A link, so that it also works without scripts. */
export function AskLink({
  to,
  label,
  onClick,
  children,
}: {
  to: string
  label: string
  onClick?: () => void
  children: ReactNode
}) {
  return (
    <QuestionLink
      href={`${TEAM}?${to}`}
      aria-label={label}
      onClick={onClick}
      className={buttonVariants({ variant: 'outline', className: 'md:h-11' })}
    >
      {children}
    </QuestionLink>
  )
}

/** Says what will happen, and asks for a fresh code before it does. */
export function ChangeForm({
  title,
  button,
  busy,
  state,
  pending,
  codeHint = 'From your own code app.',
  children,
  ...props
}: Omit<ComponentProps<typeof ActionForm>, 'title' | 'help' | 'aria-label'> & {
  /** Names the form. */
  title: string
  button: string
  busy: string
  state: FormState<'appCode'>
  codeHint?: string
}) {
  useTellPending(pending)
  return (
    <ActionForm
      aria-label={title}
      state={state}
      pending={pending}
      className="border-destructive bg-card rounded-md border-2 p-5"
      {...props}
    >
      {children}
      <div className="max-w-sm">
        <CodeField label="App code" name="appCode" fault={state.faults?.appCode} hint={codeHint} autoFocus />
      </div>
      <div className="flex flex-wrap gap-3">
        <SubmitButton pending={pending} busy={busy} variant="destructive">
          {button}
        </SubmitButton>
        <QuestionLink href={TEAM} className={buttonVariants({ variant: 'ghost', size: 'lg' })}>
          Cancel
        </QuestionLink>
      </div>
    </ActionForm>
  )
}
