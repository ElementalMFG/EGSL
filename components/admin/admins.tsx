'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AskLink, ChangeForm } from '@/components/admin/change-form'
import { useIsNewest } from '@/components/admin/newest-change'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { CodeField, inGroups } from '@/components/auth/code-field'
import { TextField } from '@/components/auth/text-field'
import { Notice } from '@/components/blocks/notice'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { addAdmin, changeAdmin } from '@/lib/auth/actions'
import { type AdminChange, type AdminState, SAYS } from '@/lib/auth/form-state'

export type AdminRow = {
  id: string
  email: string
  name: string | null
  isMe: boolean
  /** False while the two code apps are not set up. */
  finished: boolean
  apps: number
  lastSignIn: string
}

/** The change that the address asks for. */
type Asked = { what: 'remove' | 'reset'; id: string }

/** What came of a change, until the next one. A set-up code stands here this once. */
function Done({ change }: { change: AdminChange }) {
  const box = useRef<HTMLDivElement>(null)
  const isNewest = useIsNewest(change)
  // The button that had the focus may be gone.
  useEffect(() => {
    if (isNewest) box.current?.focus()
  }, [change, isNewest])
  if (!isNewest) return null

  return (
    <div ref={box} tabIndex={-1} className="flex flex-col gap-4 outline-none">
      {change.what === 'removed' ? (
        <Notice kind="success" title={`${change.email} is removed.`}>
          They are signed out everywhere and cannot open the admin area any more.
        </Notice>
      ) : (
        <Notice
          kind="success"
          title={
            change.what === 'added'
              ? `${change.email} is added.`
              : `The code apps of ${change.email} are reset.`
          }
        >
          <p>Tell them this set-up code now, in person or on the phone. Never send it by email or text.</p>
          <p className="text-foreground font-mono text-3xl font-bold tracking-wider break-normal">
            {inGroups(change.setupCode)}
          </p>
          <p>
            It is valid for one hour, and you see it only this once. They sign in with their password, type
            the code and set up two code apps.
          </p>
        </Notice>
      )}
      {change.what === 'reset' && (
        <Link
          href="/admin/team"
          scroll={false}
          prefetch={false}
          className={buttonVariants({ variant: 'outline', className: 'self-start md:h-11' })}
        >
          Done, hide the code
        </Link>
      )}
    </div>
  )
}

/** The admins, and the question about a change to one of them right below. */
export function Admins({
  rows,
  asked,
  initial,
}: {
  rows: AdminRow[]
  asked: Asked | null
  initial?: AdminState
}) {
  // Each press asks anew, also about the person who was asked about last: nothing of an old answer may stay.
  const [presses, setPresses] = useState(0)
  const ask = () => setPresses(presses + 1)
  const finished = rows.filter((row) => row.finished)
  const isLast = (row: AdminRow) => row.finished && finished.length === 1
  const person = rows.find(({ id }) => id === asked?.id)
  const offered = person && (asked?.what === 'reset' ? !person.isMe : !isLast(person))

  return (
    <div className="flex flex-col gap-4">
      <ResponsiveTable
        caption="Admins"
        columns={[
          { key: 'email', label: 'Email' },
          { key: 'lastSignIn', label: 'Last sign-in' },
          { key: 'apps', label: 'Code apps' },
          { key: 'change', label: 'Change' },
        ]}
        rows={rows.map((row) => ({
          id: row.id,
          email: (
            <span className="flex flex-col items-start gap-1 wrap-anywhere sm:min-w-52">
              {row.email}
              {row.name && <span className="text-muted-foreground font-normal">{row.name}</span>}
              {row.isMe && <Badge variant="secondary">You</Badge>}
              {!row.finished && <Badge variant="outline">Set-up not finished</Badge>}
            </span>
          ),
          lastSignIn: row.lastSignIn,
          apps: row.apps,
          change: (
            <span className="flex flex-wrap gap-2">
              {!row.isMe && (
                <AskLink to={`reset=${row.id}`} label={`Reset code apps of ${row.email}`} onClick={ask}>
                  Reset code apps
                </AskLink>
              )}
              {!isLast(row) && (
                <AskLink to={`remove=${row.id}`} label={`Remove ${row.email}`} onClick={ask}>
                  Remove
                </AskLink>
              )}
              {row.isMe && isLast(row) && <span className="text-muted-foreground">None</span>}
            </span>
          ),
        }))}
      />
      {asked && (
        <Question
          key={`${asked.what}-${asked.id}-${presses}`}
          what={asked.what}
          person={offered ? person : undefined}
          initial={initial}
        />
      )}
      {finished.length === 1 && (
        <p className="text-muted-foreground">
          {SAYS.lastAdmin} Add a second admin, so that somebody can help if you lose both devices.
        </p>
      )}
    </div>
  )
}

/** Asks about one change and says what came of it. */
function Question({
  what,
  person,
  initial = {},
}: {
  what: Asked['what']
  /** Nobody, when the change is not possible, or not any more. */
  person?: AdminRow
  initial?: AdminState
}) {
  const [state, action, pending] = useActionState(changeAdmin, initial)
  if (state.done) return <Done change={state.done} />
  if (!person) return null

  return (
    <ChangeForm
      title={what === 'remove' ? 'Remove admin' : 'Reset code apps'}
      button={what === 'remove' ? 'Remove' : 'Reset'}
      busy={what === 'remove' ? 'Removing' : 'Resetting'}
      action={action}
      state={state}
      pending={pending}
    >
      <input type="hidden" name="what" value={what} />
      <input type="hidden" name="user" value={person.id} />
      <div className="flex flex-col gap-2">
        <h2 className="text-xl">
          {what === 'remove' ? `Remove ${person.email}?` : `Reset the code apps of ${person.email}?`}
        </h2>
        <p className="text-muted-foreground max-w-prose">
          {what === 'reset'
            ? 'For somebody who lost both devices. First make sure it is really them: meet them, or call a number you knew before. They are signed out everywhere, and you get a new set-up code to tell them.'
            : person.isMe
              ? 'This is you. You are signed out at once, and only another admin can add you again.'
              : 'They are signed out everywhere at once and cannot open the admin area any more. Their customer account stays.'}
        </p>
      </div>
    </ChangeForm>
  )
}

/** Adds somebody who has an account already. */
export function AddAdminForm({
  titleId,
  person,
  initial = {},
}: {
  titleId: string
  /** The id of the admin who is signed in. */ person: string
  initial?: AdminState
}) {
  const [state, action, pending] = useActionState(addAdmin, initial)
  return (
    <div className="flex flex-col gap-5">
      {state.done && <Done change={state.done} />}
      <ActionForm
        aria-labelledby={titleId}
        action={action}
        state={state}
        pending={pending}
        keep={{ name: 'add-admin', fields: ['email'], person }}
      >
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.email}
          fault={state.faults?.email}
          hint="The address of their account on this website."
        />
        <CodeField
          label="App code"
          name="appCode"
          fault={state.faults?.appCode}
          hint="From your own code app."
        />
        <SubmitButton pending={pending} busy="Adding">
          Add admin
        </SubmitButton>
      </ActionForm>
    </div>
  )
}
