// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import { TryAgain } from '@/components/blocks/fault'

// What e2e/errors.spec.ts cannot bring about: Next.js keeps the last pages in the document, hidden. jsdom has no
// checkVisibility().

afterEach(() => document.body.replaceChildren())

test('the focus goes to the page that is shown, not to one that is kept hidden', async () => {
  document.body.innerHTML = '<main id="kept"></main><main id="shown"></main>'
  for (const main of document.querySelectorAll('main')) {
    main.checkVisibility = () => main.id === 'shown'
  }
  const { unmount } = render(<TryAgain retry={() => {}} />)
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  unmount()
  await waitFor(() => expect(document.activeElement?.id).toBe('shown'))
})
