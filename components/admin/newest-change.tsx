'use client'

import { createContext, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import type { AdminChange } from '@/lib/auth/form-state'

const Newest = createContext<{ change: AdminChange | null; tell: (change: AdminChange) => void }>({
  change: null,
  tell: () => {},
})

/** Around the forms that change an admin: a new set-up code ends the one before, so only the newest may stand. */
export function NewestChange({ children }: { children: ReactNode }) {
  const [change, tell] = useState<AdminChange | null>(null)
  return <Newest value={useMemo(() => ({ change, tell }), [change])}>{children}</Newest>
}

/** Whether nothing was changed after this. Without scripts a page only ever holds one change. */
export function useIsNewest(mine: AdminChange): boolean {
  const { change, tell } = useContext(Newest)
  useLayoutEffect(() => tell(mine), [mine, tell])
  return !change || change === mine
}
