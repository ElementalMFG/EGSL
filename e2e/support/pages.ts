/** Every page the browser checks visit. Add each page here as it is built. */
export const PAGES: readonly { path: string; reference: boolean }[] = [
  // `reference` marks the pages under /design, which exist only with ENABLE_REFERENCE_PAGE=1.
  { path: '/', reference: false },
  { path: '/contact', reference: false },
  // With nobody signed in. What an admin sees needs the real service: e2e/accounts/ checks it.
  { path: '/login', reference: false },
  { path: '/signup', reference: false },
  { path: '/reset-password', reference: false },
  // Without a link these two say that the link is old.
  { path: '/auth/confirm', reference: false },
  { path: '/auth/signed-out-everywhere', reference: false },
  // What needs a session or an email that was asked for is looked at in e2e/accounts/: each step by
  // expectAccessible() in the flow that reaches it, the rest in signed-in-pages.spec.ts.
  { path: '/design', reference: true },
  { path: '/design/frame', reference: true },
  { path: '/design/frame/filled', reference: true },
  { path: '/design/sign-in', reference: true },
  { path: '/design/admin', reference: true },
  { path: '/design/admin/fault', reference: true },
  { path: '/design/admin/loading', reference: true },
  { path: '/design/sparkle', reference: true },
  // The third, /design/faults/frame, has no header or footer: e2e/errors.spec.ts checks it.
  { path: '/design/faults/section', reference: true },
  { path: '/design/faults/page', reference: true },
]
