'use client'

import { Suspense, useState, type ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'

/** Stands in the frame while a page of the admin area is on its way. */
export function AdminWaiting() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading
      </p>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-56 w-full" />
      <div className="grid gap-8 lg:grid-cols-2">
        <Skeleton className="h-72" />
        <Skeleton className="h-72" />
      </div>
    </>
  )
}

/**
 * Shows that, in place of a `loading.tsx`: with one, the server sends the waiting page first and a script puts the
 * real one in its place, so without scripts nobody would ever see it. The page somebody arrives on therefore comes
 * whole, and only the pages they go on to are waited for here.
 */
export function WaitForPage({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [arrivedOn] = useState(pathname)
  const [hasLeft, setHasLeft] = useState(false)
  if (!hasLeft && pathname !== arrivedOn) setHasLeft(true)

  if (!hasLeft && pathname === arrivedOn) return children
  return (
    <Suspense key={pathname} fallback={<AdminWaiting />}>
      {children}
    </Suspense>
  )
}
