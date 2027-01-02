'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { cn } from 'cn'
import { WithPathname, type Pathname } from '@/components/shell/with-pathname'
import { buttonVariants } from '@/components/ui/button'
import { isSignInPage } from '@/lib/auth/sign-in-pages'

/** With wider text spacing the row of the header is too full for one line; then the words go onto two. */
const WRAPS = 'h-auto min-h-11 shrink py-1 text-sm leading-tight whitespace-normal md:h-auto md:min-h-10'

/** Back to this page afterwards, or to where the pages of signing in lead already. */
function queryFor(pathname: Pathname, search: string) {
  if (pathname === null) return ''
  const next = isSignInPage(pathname)
    ? new URLSearchParams(search).get('next')
    : pathname + (search && `?${search}`)
  return next ? `?${new URLSearchParams({ next })}` : ''
}

function Links({ query, className }: { query: string; className?: string }) {
  return (
    <>
      <Link
        href={`/login${query}`}
        prefetch={false}
        className={cn(buttonVariants({ variant: 'ghost' }), WRAPS, 'xl:px-2', className)}
      >
        Sign In
      </Link>
      <Link
        href={`/signup${query}`}
        prefetch={false}
        className={cn(buttonVariants({ variant: 'outline' }), WRAPS, 'font-bold xl:px-2.5', className)}
      >
        Get Started
      </Link>
    </>
  )
}

type Props = { className?: string }

/** For a page that many addresses share: an address in it would be that of another visitor. */
export const SignInLinksWithoutWayBack = ({ className }: Props) => <Links query="" className={className} />

function WithSearch({ className }: Props) {
  const search = useSearchParams().toString()
  return (
    <WithPathname render={(pathname) => <Links query={queryFor(pathname, search)} className={className} />} />
  )
}

/** What the header offers somebody who is not signed in. */
export function SignInLinks({ className }: Props) {
  return (
    // What follows the "?" is not known when a page is built.
    <Suspense
      fallback={
        <WithPathname render={(pathname) => <Links query={queryFor(pathname, '')} className={className} />} />
      }
    >
      <WithSearch className={className} />
    </Suspense>
  )
}
