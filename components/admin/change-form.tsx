'use client'

import type { ComponentProps, ReactNode } from 'react'
import Link from 'next/link'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CodeField } from '@/components/auth/code-field'
import { buttonVariants } from '@/components/ui/button'
import type { FormState } from '@/lib/auth/form-state'

const TEAM = '/admin/team'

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
    <Link
      href={`${TEAM}?${to}`}
      scroll={false}
      prefetch={false}
      aria-label={label}
      onClick={onClick}
      className={buttonVariants({ variant: 'outline', className: 'md:h-11' })}
    >
      {children}
    </Link>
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
        <Link
          href={TEAM}
          scroll={false}
          prefetch={false}
          className={buttonVariants({ variant: 'ghost', size: 'lg' })}
        >
          Cancel
        </Link>
      </div>
    </ActionForm>
  )
}
