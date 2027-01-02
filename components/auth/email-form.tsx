'use client'

import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import Link from 'next/link'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CheckField } from '@/components/auth/check-field'
import { CodeField } from '@/components/auth/code-field'
import { RobotCheck } from '@/components/auth/robot-check'
import { Notice } from '@/components/blocks/notice'
import { buttonVariants } from '@/components/ui/button'
import { confirmLink, giveEmailCode, sendCodeAgain, sendLinkAgain } from '@/lib/auth/actions'
import type { CodeKind } from '@/lib/auth/email-link'
import { SAYS } from '@/lib/auth/form-state'

// What comes after an email with a code and a link: typing the code, and the press on the page of the link.

type Help = {
  /** Stands below a message that the service is down. */
  help: ReactNode
}

/** The code from the email. */
export function EmailCodeForm({
  stay,
  help,
}: Help & { /** Ticked already on the page before. */ stay: boolean }) {
  const [state, action, pending] = useActionState(giveEmailCode, { stay })
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <CodeField
        label="Code"
        name="code"
        fault={state.faults?.code}
        hint="Eight digits, from the newest email."
        autoFocus
      />
      <div className="-my-2">
        <CheckField label="Stay signed in" name="stay" checked={state.stay} />
      </div>
      <SubmitButton pending={pending} busy="Checking">
        Sign In
      </SubmitButton>
    </ActionForm>
  )
}

const never = () => () => {}

/**
 * Whether this many seconds are over. Without scripts nobody could count them, so there they always are: the server
 * has limits of its own.
 */
function useIsOver(seconds: number) {
  const counts = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const [over, setOver] = useState(seconds === 0)
  useEffect(() => {
    const timer = setTimeout(() => setOver(true), seconds * 1000)
    return () => clearTimeout(timer)
  }, [seconds])
  return !counts || over
}

/** The same email once more. `wait` is how many seconds are left of the minute after the last one. */
export function SendAgain({
  kind,
  wait,
  asked,
  robotCheck,
}: {
  kind: CodeKind
  robotCheck: boolean
  wait: number
  /** When the last one was asked for. */ asked: number
}) {
  const [state, action, pending] = useActionState(sendCodeAgain, { robotCheck })
  return (
    <ActionForm action={action} state={state} pending={pending} className="gap-2">
      <input type="hidden" name="kind" value={kind} />
      <RobotCheck state={state} />
      {/* New for each email, so that the minute begins again. */}
      <AgainButton key={asked} wait={wait} pending={pending} />
      {/* Always there, or a screen reader would not say what comes into it (WCAG 4.1.3). */}
      <p role="status" className="text-center empty:absolute">
        {state.sent && 'Asked for again. Please also look into your spam folder.'}
      </p>
    </ActionForm>
  )
}

function AgainButton({ wait, pending }: { wait: number; pending: boolean }) {
  const ready = useIsOver(wait)
  const hint = useId()
  return (
    <>
      <SubmitButton
        variant="outline"
        pending={pending || !ready}
        busy={pending ? 'Sending' : undefined}
        aria-describedby={ready ? undefined : hint}
        onClick={(event) => {
          if (!ready) event.preventDefault()
        }}
        className="aria-disabled:border-input aria-disabled:text-muted-foreground w-full aria-disabled:cursor-not-allowed"
      >
        Send again
      </SubmitButton>
      {/* It keeps its place when it is not needed any more, so nothing jumps. */}
      <p
        id={hint}
        className={`text-muted-foreground text-center text-sm noscript:hidden ${ready ? 'invisible' : ''}`}
      >
        You can send it again after a minute.
      </p>
    </>
  )
}

/** The press that uses up the link of an email, or the way on when the link is old. */
export function LinkForm({
  link,
  isReset,
  canSendAgain,
  help,
}: Help & {
  /** Which link this page shows: another tab can open another one. */ link: string
  isReset: boolean
  /** Whether the link still says whom it was for. */ canSendAgain: boolean
}) {
  const [state, action, pending] = useActionState(confirmLink, {})
  const [again, sendAgain, sending] = useActionState(sendLinkAgain, {})
  // Without scripts only the last form that was sent has an answer.
  if (state.old || again.problem) {
    return (
      <OldLink takesFocus>
        {canSendAgain ? (
          <ActionForm action={sendAgain} state={again} pending={sending} help={help}>
            <input type="hidden" name="link" value={link} />
            <SubmitButton pending={sending} busy="Sending">
              Send a new one
            </SubmitButton>
          </ActionForm>
        ) : (
          <SignInLink />
        )}
      </OldLink>
    )
  }

  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      <input type="hidden" name="link" value={link} />
      {/* Here and not in the frame, because it is not true of an old link. */}
      <p className="text-muted-foreground text-center">
        {isReset
          ? 'One press, and you can set a new password.'
          : 'One press, and you are signed in on this device.'}
      </p>
      <div className="-my-2">
        <CheckField label="Stay signed in" name="stay" checked={state.stay} />
      </div>
      <SubmitButton pending={pending} busy={isReset ? 'One moment' : 'Signing in'}>
        {isReset ? 'Continue' : 'Sign In'}
      </SubmitButton>
    </ActionForm>
  )
}

/** Says that the link is over, and holds the way on. */
export function OldLink({
  takesFocus = false,
  why = 'A link works once, and for one hour.',
  children,
}: {
  why?: string
  /** After a press, when the button that had the focus is gone. */ takesFocus?: boolean
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (takesFocus) box.current?.focus()
  }, [takesFocus])
  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-5 outline-none">
      <Notice kind="error" title={SAYS.oldLink}>
        {why}
      </Notice>
      {children}
    </div>
  )
}

export const SignInLink = () => (
  <Link href="/login" className={buttonVariants({ size: 'lg' })}>
    Sign In
  </Link>
)
