'use client'

import type { ComponentProps } from 'react'
import { forgetForms } from '@/lib/auth/keep-form'

/**
 * Signs out on this device. A plain form, because only a whole new page drops what the browser still holds. What it
 * kept of half-sent forms goes too: others may use the computer next (research R14).
 */
export function SignOutForm(props: Omit<ComponentProps<'form'>, 'action' | 'method' | 'onSubmit'>) {
  return <form action="/auth/sign-out" method="post" onSubmit={forgetForms} {...props} />
}
