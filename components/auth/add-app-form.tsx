'use client'

import { useActionState, useEffect, useRef, useState, type ReactNode } from 'react'
import Image from 'next/image'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CheckField } from '@/components/auth/check-field'
import { CodeField, inGroups } from '@/components/auth/code-field'
import { TextField } from '@/components/auth/text-field'
import { Notice } from '@/components/blocks/notice'
import { Button } from '@/components/ui/button'
import { addOwnApp, addSetupApp } from '@/lib/auth/actions'
import type { AddAppState, NewApp } from '@/lib/auth/form-state'

/** Copies the key. Without scripts it is not there. */
function CopyKey({ secret }: { secret: string }) {
  const [said, setSaid] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-x-3 noscript:hidden">
      <Button
        variant="outline"
        className="md:h-11"
        onClick={async () => {
          const copied = await navigator.clipboard.writeText(secret).then(
            () => true,
            () => false,
          )
          setSaid(copied ? 'Copied' : 'It could not be copied. Please type it.')
        }}
      >
        {said === 'Copied' ? <CheckIcon aria-hidden="true" /> : <CopyIcon aria-hidden="true" />}
        Copy key
      </Button>
      <span role="status">{said}</span>
    </div>
  )
}

/** The picture and the key of a new app. */
function AppKey({ app }: { app: NewApp }) {
  const heading = useRef<HTMLHeadingElement>(null)
  // The button that had the focus is gone.
  useEffect(() => heading.current?.focus(), [app.secret])

  return (
    <div className="flex flex-col gap-4">
      <h2 ref={heading} tabIndex={-1} className="text-xl outline-none">
        Scan this with {app.name}
      </h2>
      <p className="text-muted-foreground">
        Open the code app on that device, choose to add an account, and point its camera at the picture.
      </p>
      {/* As large as the card allows, for the camera. The white margin it needs is part of the picture, which has no
          ground of its own. */}
      <div className="bg-foreground w-full max-w-81 self-center overflow-hidden rounded-md">
        <Image
          src={app.qrCode}
          alt="QR code"
          width={324}
          height={324}
          unoptimized
          loading="eager"
          className="h-auto w-full"
        />
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-muted-foreground">
          No camera, or is the app on this device? Put this key into the app instead:
        </p>
        <p className="bg-muted rounded-sm px-3 py-2 font-mono text-lg tracking-wide break-normal">
          {inGroups(app.secret)}
        </p>
        <CopyKey secret={app.secret} />
      </div>
    </div>
  )
}

/**
 * Adds a code app in two steps: a name for the device, then the picture and a code from the new app. In the set-up of
 * an admin (`setup`), or for one at work, who first gives a code from an app they have.
 */
export function AddAppForm({
  setup,
  next,
  help,
  initial = {},
  ...props
}: {
  /** Which app of the set-up it is. */
  setup?: 'first' | 'second'
  next?: string
  help?: ReactNode
  initial?: AddAppState
  'aria-labelledby'?: string
}) {
  const [state, action, pending] = useActionState(setup ? addSetupApp : addOwnApp, initial)
  const { app, faults } = state

  return (
    <ActionForm action={action} state={state} pending={pending} help={help} {...props}>
      {next && <input type="hidden" name="next" value={next} />}
      {state.added && (
        <Notice kind="success" title={`${state.added} is added.`}>
          You can sign in with a code from it now.
        </Notice>
      )}
      {app ? (
        <>
          <input type="hidden" name="step" value="confirm" />
          <AppKey app={app} />
          <CodeField
            key="code"
            label="Code from the new app"
            name="code"
            fault={faults?.code}
            hint={
              setup
                ? 'The six digits that the app shows now.'
                : 'The six digits that the new app shows now. Type them within two minutes.'
            }
          />
          {setup === 'second' && (
            <CheckField
              label="Both apps are on different devices"
              name="twoDevices"
              checked={state.twoDevices}
              fault={faults?.twoDevices}
            />
          )}
          <SubmitButton pending={pending} busy="Checking">
            Add app
          </SubmitButton>
        </>
      ) : (
        <>
          {!setup && (
            <CodeField
              key="appCode"
              label="App code"
              name="appCode"
              fault={faults?.appCode}
              hint="From an app you have already."
            />
          )}
          <TextField
            label="Device name"
            name="name"
            autoComplete="off"
            maxLength={40}
            defaultValue={state.name}
            fault={faults?.name}
            hint="So that you can tell your apps apart, for example: Work phone."
            autoFocus={!!setup}
          />
          <SubmitButton pending={pending} busy="One moment">
            Show QR code
          </SubmitButton>
        </>
      )}
    </ActionForm>
  )
}
