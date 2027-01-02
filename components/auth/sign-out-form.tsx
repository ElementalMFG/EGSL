'use client'

import type { ComponentProps } from 'react'

/** What lib/auth/keep-form.ts keeps begins with this. */
const KEPT = 'eg-form:'

function forgetForms() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(KEPT)) sessionStorage.removeItem(key)
  } catch {
    // A browser that lets nobody look has kept nothing.
  }
}

/**
 * Signs out on this device. A plain form, because only a whole new page drops what the browser still holds. What it
 * kept of half-sent forms goes too: others may use the computer next (research R14).
 */
export function SignOutForm(props: Omit<ComponentProps<'form'>, 'action' | 'method' | 'onSubmit'>) {
  return <form action="/auth/sign-out" method="post" onSubmit={forgetForms} {...props} />
}
