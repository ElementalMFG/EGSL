'use client'

import { useActionState, useEffect, useRef, type ReactNode } from 'react'
import Link from 'next/link'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { OldLink, SignInLink } from '@/components/auth/email-form'
import { Notice } from '@/components/blocks/notice'
import { buttonVariants } from '@/components/ui/button'
import { confirmAddress, signOutByLink } from '@/lib/auth/actions'

// The pages of the two links that sign nobody in: a new address that staff began, and signing out everywhere.

type Help = { /** Whom to ask. */ help: ReactNode }

/** What came of the press. It takes the focus, as the button is gone. */
function Done({ title, children }: { title: string; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <Notice kind="success" title={title}>
        {children}
      </Notice>
    </div>
  )
}

/** The press in the new mailbox, which proves it. */
export function NewAddressForm({
  link,
  address,
  help,
}: Help & {
  /** Which link this page shows. */ link: string
  /** Null: the link is old. */ address: string | null
}) {
  const [state, action, pending] = useActionState(confirmAddress, {})
  if (state.done) {
    return (
      <>
        <Done title="Your address is confirmed.">
          <p className="wrap-anywhere">From now on you sign in with {state.done}.</p>
        </Done>
        <SignInLink />
      </>
    )
  }
  if (state.old || !address) {
    return (
      <OldLink takesFocus={state.old} why="It works for one hour. Please ask us to send you a new one.">
        {help}
      </OldLink>
    )
  }
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <input type="hidden" name="link" value={link} />
      <p className="text-muted-foreground text-center text-pretty">
        Your account gets the address <span className="text-foreground wrap-anywhere">{address}</span>. All
        devices are signed out, and you sign in again. Only press if you asked us for this.
      </p>
      <SubmitButton pending={pending} busy="Confirming">
        Confirm
      </SubmitButton>
    </ActionForm>
  )
}

const NewPasswordLink = () => (
  <Link href="/reset-password" prefetch={false} className={buttonVariants({ size: 'lg' })}>
    Set a new password
  </Link>
)

/** The link is damaged, or its seven days are over. */
export const OldSignOutLink = ({ takesFocus }: { takesFocus?: boolean }) => (
  <OldLink
    takesFocus={takesFocus}
    why="It works for seven days. A new password also signs out all other devices."
  >
    <NewPasswordLink />
  </OldLink>
)

/** One press ends every session of the person whom the email was about. The page names nobody. */
export function SignOutEverywhereForm({ token, help }: Help & { token: string }) {
  const [state, action, pending] = useActionState(signOutByLink, {})
  if (state.done) {
    return (
      <>
        <Done title="All devices are signed out.">
          If somebody else was in your account, they may know your password. Please set a new one now.
        </Done>
        <NewPasswordLink />
      </>
    )
  }
  if (state.old) return <OldSignOutLink takesFocus />
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <input type="hidden" name="token" value={token} />
      {/* Here and not in the frame, because it is over after the press. */}
      <p className="text-muted-foreground text-center text-pretty">
        Was it not you? One press signs out your account on all devices. Then you set a new password.
      </p>
      <SubmitButton pending={pending} busy="Signing out">
        Sign out everywhere
      </SubmitButton>
    </ActionForm>
  )
}
