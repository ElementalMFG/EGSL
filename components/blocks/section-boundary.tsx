'use client'

import { Suspense, useEffect, useId, type ReactNode } from 'react'
import { catchError, type ErrorInfo } from 'next/error'
import { Arrived, forgetPress, Reference, TryAgain } from '@/components/blocks/fault'
import { Notice } from '@/components/blocks/notice'

function SectionFault({ title, owner }: { title: string; owner: string }, { error, retry }: ErrorInfo) {
  return (
    <Notice kind="error" title={title}>
      <p>The rest of the page still works.</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <TryAgain retry={retry} owner={owner} />
        <Reference error={error} />
      </div>
    </Notice>
  )
}

const Boundary = catchError(SectionFault)

/**
 * Keeps a fault in one section away from the rest of the page (research R7). `title` says what is missing:
 * "The packages cannot be shown right now". Put it in a `<section>` below the heading, which gets the focus
 * when "Try again" has worked. For a part that waits for data pass `fallback`, its placeholder, and no
 * `<Suspense>` of your own around the whole part: its placeholder would be taken for the contents. After "Try
 * again" the placeholder takes the place of the message and its button while a slow part streams in; the focus
 * falls to the page, and goes to the heading when the part is there.
 */
export function SectionBoundary({
  title,
  fallback,
  children,
}: {
  title: string
  fallback?: ReactNode
  children: ReactNode
}) {
  const owner = useId()
  // Also when Next.js keeps the page that is left, hidden.
  useEffect(() => () => forgetPress(owner), [owner])
  const contents = (
    <>
      {children}
      <Arrived owner={owner} />
    </>
  )

  return (
    <Boundary title={title} owner={owner}>
      {fallback === undefined ? contents : <Suspense fallback={fallback}>{contents}</Suspense>}
    </Boundary>
  )
}
