import { expect, it } from 'vitest'

it('imports server-only without throwing under Vitest', async () => {
  await expect(import('server-only')).resolves.toBeDefined()
})
