'use client'

import { Fragment, useLayoutEffect, useState, type ReactNode } from 'react'

/**
 * Next.js keeps the last pages in the browser, hidden, with all that was typed and answered. What stands in here is
 * new when somebody comes back, so that a code or a key that is shown once is not shown again (research R14).
 */
export function NewEachVisit({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0)
  useLayoutEffect(() => () => setVisit((count) => count + 1), [])
  return <Fragment key={visit}>{children}</Fragment>
}
