'use client'

import { useActionState } from 'react'
import { SmartphoneIcon } from 'lucide-react'
import { AskLink, ChangeForm } from '@/components/admin/change-form'
import { Notice } from '@/components/blocks/notice'
import { removeOwnApp } from '@/lib/auth/actions'
import type { RemoveAppState } from '@/lib/auth/form-state'

export type CodeApp = { id: string; name: string; added: string }

/** The admin's own code apps. The question about a removal stands in the row it is about. */
export function CodeApps({
  apps,
  titleId,
  asked,
  initial = {},
}: {
  apps: CodeApp[]
  titleId: string
  /** The app that the address asks to remove. */
  asked: string | null
  initial?: RemoveAppState
}) {
  const [state, action, pending] = useActionState(removeOwnApp, initial)
  const canRemove = apps.length > 1

  return (
    <div className="flex flex-col gap-4">
      {state.removed && !apps.some(({ id }) => id === asked) && (
        <Notice kind="success" title="The code app is removed." />
      )}
      <ul aria-labelledby={titleId} className="divide-border border-border flex flex-col divide-y border-y">
        {apps.map(({ id, name, added }) => (
          <li key={id} className="flex flex-col gap-4 py-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <SmartphoneIcon aria-hidden="true" className="text-brand size-6 shrink-0" />
              <div className="min-w-0 flex-1 basis-32">
                <p className="font-medium">{name}</p>
                <p className="text-muted-foreground text-sm">Added {added}</p>
              </div>
              {canRemove && asked !== id && (
                <AskLink to={`app=${id}`} label={`Remove ${name}`}>
                  Remove
                </AskLink>
              )}
            </div>
            {canRemove && asked === id && (
              <ChangeForm
                title="Remove code app"
                button="Remove"
                busy="Removing"
                action={action}
                state={state}
                pending={pending}
                codeHint="From the app you keep."
              >
                <input type="hidden" name="app" value={id} />
                <p>
                  Codes from {name} will not work any more. If you signed in with it, you sign in again
                  afterwards. Then add another app, so that you have two.
                </p>
              </ChangeForm>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
