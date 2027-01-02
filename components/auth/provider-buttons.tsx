'use client'

import { useActionState, useState, type ReactNode } from 'react'
import Image from 'next/image'
import { ActionForm, SubmitButton } from '@/components/auth/action-form'
import { continueWith } from '@/lib/auth/actions'
import { PROVIDER_NAMES } from '@/lib/auth/form-state'

/** Another account that signs in here. */
export type Provider = keyof typeof PROVIDER_NAMES

/**
 * The companies' own files, unchanged, as both ask. Google's is a whole button of 40 pixels with its mark of 20 in the
 * middle, and only that part shows.
 */
const MARKS: Record<Provider, { src: string; size: number }> = {
  google: { src: '/brand/google.svg', size: 40 },
  azure: { src: '/brand/microsoft.svg', size: 21 },
}
const Mark = ({ src, size }: { src: string; size: number }) => (
  <span className="grid size-5 shrink-0 place-content-center overflow-hidden">
    <Image unoptimized src={src} width={size} height={size} alt="" className="max-w-none" />
  </span>
)

/** A word with a line on both sides, between two ways in. */
export const Divider = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground before:bg-border after:bg-border -my-2 flex items-center gap-4 before:h-px before:flex-1 after:h-px after:flex-1">
    {children}
  </p>
)

/**
 * The ways in with another account, inside a form. Never the first button there, or the Enter key would press it. The
 * ground stays dark also under the pointer: both companies ask for that around their marks.
 */
export function ProviderButtons({
  providers,
  pending,
  pressed,
  onPress,
}: {
  providers: readonly Provider[]
  pending: boolean
  /** Which one sent the form. */
  pressed: string | null
  onPress: (provider: Provider) => void
}) {
  if (providers.length === 0) return null
  return (
    <>
      <Divider>or continue with</Divider>
      <div className={providers.length > 1 ? 'grid gap-3 sm:grid-cols-2' : 'grid'}>
        {providers.map((provider) => (
          <SubmitButton
            key={provider}
            name="provider"
            value={provider}
            variant="ghost"
            pending={pending}
            busy={pressed === provider ? `Opening ${PROVIDER_NAMES[provider]}` : undefined}
            onClick={() => onPress(provider)}
            className="border-input bg-card text-foreground hover:bg-card hover:border-foreground gap-2.5 px-3 text-sm whitespace-normal"
          >
            {!(pending && pressed === provider) && <Mark {...MARKS[provider]} />}
            Continue with {PROVIDER_NAMES[provider]}
          </SubmitButton>
        ))}
      </div>
    </>
  )
}

/** The same where the form around it is about something else. */
export function ProviderForm({
  providers,
  next,
  help,
}: {
  providers: readonly Provider[]
  /** The page to return to. Checked again on the server. */
  next?: string
  /** Stands below a message that the service is down. */
  help: ReactNode
}) {
  const [state, action, pending] = useActionState(continueWith, {})
  const [pressed, setPressed] = useState<Provider | null>(null)
  if (providers.length === 0) return null
  return (
    <ActionForm action={action} state={state} pending={pending} help={help}>
      {next && <input type="hidden" name="next" value={next} />}
      <ProviderButtons providers={providers} pending={pending} pressed={pressed} onPress={setPressed} />
    </ActionForm>
  )
}
