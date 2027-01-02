'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { AccountInMenuView, AccountInRowView, AccountNoteView } from '@/components/auth/account-views'
import { SignInLinksWithoutWayBack } from '@/components/auth/sign-in-links'
import type { ShownAccount } from '@/lib/auth/shown-account'

// The same as account-slot.tsx for a page that the server must not make for each visit: the browser asks.

/** Not known yet: `undefined`. */
const Asked = createContext<ShownAccount | null | undefined>(undefined)

export function AskedAccount({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<ShownAccount | null>()
  useEffect(() => {
    const leaving = new AbortController()
    fetch('/auth/account', { signal: leaving.signal })
      .then((answer) => (answer.ok ? (answer.json() as Promise<ShownAccount | null>) : null))
      // No answer: the links still lead on whoever is signed in already.
      .catch(() => null)
      .then((found) => {
        if (!leaving.signal.aborted) setAccount(found)
      })
    return () => leaving.abort()
  }, [])
  return <Asked value={account}>{children}</Asked>
}

/** As `AccountStandIn`. */
const StandIn = () => <SignInLinksWithoutWayBack className="invisible noscript:visible" />

export function AskedInRow() {
  const account = useContext(Asked)
  return account === undefined ? <StandIn /> : <AccountInRowView account={account} />
}

export function AskedInMenu() {
  const account = useContext(Asked)
  return account === undefined ? <StandIn /> : <AccountInMenuView account={account} />
}

export const AskedNote = () => <AccountNoteView account={useContext(Asked) ?? null} />
