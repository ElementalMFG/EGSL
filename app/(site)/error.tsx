'use client'

import type { ErrorInfo } from 'next/error'
import Link from 'next/link'
import { Reference, TryAgain } from '@/components/blocks/fault'
import { MessageCard } from '@/components/blocks/message-card'
import { buttonVariants } from '@/components/ui/button'

/** A page that failed. The header and footer around it stay (research R7). */
export default function PageError({ error, retry }: Pick<ErrorInfo, 'error' | 'retry'>) {
  return (
    <MessageCard
      alert
      title="Something went wrong"
      description="Sorry, we cannot show this page right now. Please try again, or contact us."
    >
      <div className="flex flex-wrap justify-center gap-4">
        <TryAgain retry={retry} size="lg" />
        <Link href="/contact" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Contact us
        </Link>
      </div>
      <Reference error={error} />
    </MessageCard>
  )
}
