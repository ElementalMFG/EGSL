'use client'

import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import type { AdminChange } from '@/lib/auth/form-state'

const Changes = createContext<{
  newest: AdminChange | null
  tell: (change: AdminChange) => void
  pending: boolean
  setPending: (pending: boolean) => void
}>({ newest: null, tell: () => {}, pending: false, setPending: () => {} })

/**
 * Around the forms that change an admin. Only the answer to the newest change stands: a new set-up code ends the
 * earlier one of the same person, and with one code on the page nobody reads out the wrong one.
 */
export function NewestChange({ children }: { children: ReactNode }) {
  const [newest, tell] = useState<AdminChange | null>(null)
  const [pending, setPending] = useState(false)
  return (
    <Changes value={useMemo(() => ({ newest, tell, pending, setPending }), [newest, pending])}>
      {children}
    </Changes>
  )
}

/** Whether nothing was changed after this. Without scripts a page only ever holds one change. */
export function useIsNewest(mine: AdminChange): boolean {
  const { newest, tell } = useContext(Changes)
  useLayoutEffect(() => tell(mine), [mine, tell])
  return !newest || newest === mine
}

/** Tells the links around a question that its change is on its way. */
export function useTellPending(pending: boolean) {
  const { setPending } = useContext(Changes)
  useLayoutEffect(() => {
    setPending(pending)
    return () => setPending(false)
  }, [pending, setPending])
}

/** Whether a change is on its way. Another question in its place would lose the answer, and its set-up code. */
export const useIsPending = () => useContext(Changes).pending
