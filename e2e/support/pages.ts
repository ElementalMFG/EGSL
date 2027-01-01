/** Every page the browser checks visit. Add each page here as it is built. */
export const PAGES: readonly { path: string; reference: boolean }[] = [
  // `reference` marks the pages under /design, which exist only with ENABLE_REFERENCE_PAGE=1.
  { path: '/', reference: false },
  { path: '/contact', reference: false },
  // With nobody signed in. What an admin sees needs the real service: e2e/accounts/ checks it.
  { path: '/login', reference: false },
  // Without a link it says that the link is old. /login/code needs somebody who asked for an email.
  { path: '/auth/confirm', reference: false },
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
