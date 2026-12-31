'use client'

import { catchError, type ErrorInfo } from 'next/error'
import { Reference, TryAgain } from '@/components/blocks/fault'
import { Notice } from '@/components/blocks/notice'

function SectionFault({ title }: { title: string }, { error, retry }: ErrorInfo) {
  return (
    <Notice kind="error" title={title}>
      <p>The rest of the page still works.</p>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <TryAgain retry={retry} />
        <Reference error={error} />
      </div>
    </Notice>
  )
}

/**
 * Keeps a fault in one section away from the rest of the page (research R7). `title` says what is missing:
 * "The packages cannot be shown right now". Put a part that waits for data in a `<Suspense>` inside it, and
 * the section's heading outside.
 */
export const SectionBoundary = catchError(SectionFault)
