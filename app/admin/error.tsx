'use client'

import type { ErrorInfo } from 'next/error'
import Link from 'next/link'
import { Reference, TryAgain } from '@/components/blocks/fault'
import { MessageCard } from '@/components/blocks/message-card'
import { buttonVariants } from '@/components/ui/button'

/** A page of the admin area that failed. The menu beside it stays. */
export default function AdminError({ error, retry }: Pick<ErrorInfo, 'error' | 'retry'>) {
  return (
    <MessageCard
      alert
      title="Something went wrong"
      description="This page cannot be shown right now. Please try again. If that does not help, wait a few minutes."
    >
      <div className="flex flex-wrap justify-center gap-4">
        <TryAgain retry={retry} size="lg" />
        <Link href="/admin" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Go to the dashboard
        </Link>
      </div>
      <Reference error={error} />
    </MessageCard>
  )
}
