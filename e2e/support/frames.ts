import type { Page } from '@playwright/test'

/** Whether a page stands in the admin frame instead of the public one: every admin page, and the sample. */
export const inAdminFrame = (path: string) => /^(\/design)?\/admin(\/|$)/.test(path)

/** The side menu of the admin frame, where a screen reader finds it: not while it is folded away. */
export const adminNav = (page: Page) => page.getByRole('navigation', { name: 'Admin', exact: true })
