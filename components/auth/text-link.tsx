import type { ComponentProps } from 'react'
import Link from 'next/link'

/** A link among text of the sign-in pages. Not fetched ahead: what these pages show depends on who asks. */
export const TextLink = (props: Omit<ComponentProps<typeof Link>, 'className' | 'prefetch'>) => (
  <Link
    prefetch={false}
    className="text-brand hover:text-foreground inline-flex min-h-11 items-center underline underline-offset-4"
    {...props}
  />
)
