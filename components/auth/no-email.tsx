import Link from 'next/link'
import { SendAgain } from '@/components/auth/email-form'
import { SignInHelp } from '@/components/auth/help'
import { buttonVariants } from '@/components/ui/button'
import { type Asked, waitOf } from '@/lib/auth/asked-address'
import type { CodeKind } from '@/lib/auth/email-link'
import { showsRobotCheck } from '@/lib/auth/robots'
import { signInAddress } from '@/lib/auth/sign-in-pages'
import { clientEnv } from '@/lib/env/client'

/** Stands below every form for a code from an email: what to do when the email does not come. */
export async function NoEmail({
  kind,
  page,
  asked,
}: {
  kind: CodeKind
  /** Where the address was typed. */
  page: '/login' | '/signup' | '/reset-password'
  asked: Asked
}) {
  return (
    <div className="border-border flex flex-col gap-3 border-t pt-6">
      <p className="text-muted-foreground text-center">No email? It can also be in your spam folder.</p>
      <SendAgain kind={kind} asked={asked.at} wait={waitOf(asked)} robotCheck={await showsRobotCheck()} />
      <Link
        href={signInAddress(page, asked.next, clientEnv.NEXT_PUBLIC_SITE_URL)}
        prefetch={false}
        className={buttonVariants({ variant: 'link', className: 'md:h-11' })}
      >
        Use another address
      </Link>
      <div className="text-muted-foreground">
        <SignInHelp />
      </div>
    </div>
  )
}
