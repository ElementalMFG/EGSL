import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

// 001 Task 7 (FR-017, User Story 5): short-lived links to private files. The admin client is mocked;
// who may call this is the caller's check, and the bucket's own rules are in pgTAP 050.

const storage = vi.hoisted(() => {
  const createSignedUrl = vi.fn<(path: string, expiresIn: number, options?: object) => Promise<unknown>>()
  return { createSignedUrl, from: vi.fn((_bucket: string) => ({ createSignedUrl })) }
})

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabase: () => ({ storage: { from: storage.from } }),
}))

const PATH = 'renters/zz-example/insurance.pdf'
const SIGNED_URL =
  'http://127.0.0.1:54321/storage/v1/object/sign/private-files/renters/zz-example/insurance.pdf?token=signed-token-fake'
const SECRET_KEY = 'server-fake-key'

const load = async () => (await import('@/lib/storage/private-files')).createPrivateFileUrl

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  return promise.then(
    (value) => {
      throw new Error(`resolved with ${String(value)} instead of throwing`)
    },
    (reason: unknown) => reason,
  )
}

beforeEach(() => {
  storage.from.mockClear()
  storage.createSignedUrl.mockReset()
  storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: SIGNED_URL }, error: null })
})

describe('createPrivateFileUrl', () => {
  it('has the agreed signature', async () => {
    const createPrivateFileUrl = await load()
    expectTypeOf(createPrivateFileUrl).toEqualTypeOf<(path: string, expiresIn?: number) => Promise<string>>()
  })

  it('returns the signed URL for the path in the private-files bucket', async () => {
    const createPrivateFileUrl = await load()

    await expect(createPrivateFileUrl(PATH)).resolves.toBe(SIGNED_URL)
    expect(storage.from.mock.calls).toEqual([['private-files']])
    expect(storage.createSignedUrl).toHaveBeenCalledTimes(1)
  })

  it('makes a link that expires after 300 seconds by default', async () => {
    await (
      await load()
    )(PATH)

    expect(storage.createSignedUrl).toHaveBeenCalledWith(PATH, 300)
  })

  it('passes a given expiry through', async () => {
    await (
      await load()
    )(PATH, 60)

    expect(storage.createSignedUrl).toHaveBeenCalledWith(PATH, 60)
  })

  it('throws on a storage error, without leaking the URL, the path or the key', async () => {
    // A hostile upstream message: forwarding it would put all three in the logs.
    storage.createSignedUrl.mockResolvedValue({
      data: null,
      error: new Error(`could not sign ${SIGNED_URL} for ${PATH} with ${SECRET_KEY}`),
    })
    const createPrivateFileUrl = await load()

    const thrown = await rejectionOf(createPrivateFileUrl(PATH))

    expect(thrown).toBeInstanceOf(Error)
    const { message } = thrown as Error
    expect(message).not.toBe('')
    expect(message).not.toContain(SIGNED_URL)
    expect(message).not.toContain('signed-token-fake')
    expect(message).not.toContain(PATH)
    expect(message).not.toContain(SECRET_KEY)
  })

  it('is guarded by server-only', () => {
    const source = readFileSync(new URL('../../lib/storage/private-files.ts', import.meta.url), 'utf8')
    expect(source).toMatch(/^import ['"]server-only['"]/m)
  })
})
