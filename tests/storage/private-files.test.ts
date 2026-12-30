import { readFileSync } from 'node:fs'
import * as fc from 'fast-check'
import { beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

// 001 Task 7 (FR-017, User Story 5): short-lived links to private files. The admin client is mocked;
// who may call this is the caller's check, and the bucket's own rules are in pgTAP 050.

const storage = vi.hoisted(() => {
  const createSignedUrl = vi.fn<(path: string, expiresIn: number, options?: object) => Promise<unknown>>()
  const from = vi.fn((_bucket: string) => ({ createSignedUrl }))
  return { createSignedUrl, from, createAdmin: vi.fn(() => ({ storage: { from } })) }
})

vi.mock('@/lib/supabase/admin', () => ({
  createAdminSupabase: storage.createAdmin,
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

/** The refusal must come before anything privileged happens, and must not echo the path. */
async function expectRefused(path: string, expiresIn?: number) {
  const createPrivateFileUrl = await load()

  const thrown = await rejectionOf(createPrivateFileUrl(path, expiresIn))

  expect(thrown).toBeInstanceOf(Error)
  expect(storage.createSignedUrl).not.toHaveBeenCalled()
  expect(storage.createAdmin).not.toHaveBeenCalled()
  // '', '.' and '..' occur in any sentence, so they cannot show a leak.
  if (!['', '.', '..'].includes(path)) expect((thrown as Error).message).not.toContain(path)
}

// Pieces that make up both honest paths and ones that a URL would rewrite or truncate.
const piece = fc.constantFrom(
  ...['a', 'B', '7', '_', '-', '.', '..', '/', '%', '%2e', '%2E%2E', '%2f', '?', '#'],
  ...['\\', ' ', '\t', '\n', '\0', 'é', ':'],
)
const anyPath = fc.array(piece, { maxLength: 12 }).map((pieces) => pieces.join(''))

const allowedSegment = fc
  .string({ unit: fc.constantFrom(...'abcXYZ019._-'), minLength: 1, maxLength: 8 })
  .filter((segment) => segment !== '.' && segment !== '..')
const allowedPath = fc.array(allowedSegment, { minLength: 1, maxLength: 5 }).map((parts) => parts.join('/'))

beforeEach(() => {
  storage.createAdmin.mockClear()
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

  it.each([
    ['an empty string', ''],
    ['a leading slash', '/renters/id.pdf'],
    ['a trailing slash', 'renters/id.pdf/'],
    ['an empty segment', 'renters//id.pdf'],
    ['only a dot', '.'],
    ['only two dots', '..'],
    ['a . segment at the start', './renters/id.pdf'],
    ['a . segment in the middle', 'renters/./id.pdf'],
    ['a . segment at the end', 'renters/id.pdf/.'],
    ['a .. segment at the start', '../renters/id.pdf'],
    ['a .. segment in the middle', 'renters/a/../b/id.pdf'],
    ['a .. segment at the end', 'renters/a/..'],
    ['percent-encoded dots', 'renters/a/%2e%2e/b/id.pdf'],
    ['upper-case percent-encoded dots', 'renters/a/%2E%2E/b/id.pdf'],
    ['a percent-encoded slash', 'renters/a%2fid.pdf'],
    ['a percent sign', 'renters/100%.pdf'],
    ['a question mark', 'renters/a/id.pdf?b'],
    ['a hash', 'renters/a/id.pdf#b'],
    ['a backslash', 'renters\\a\\id.pdf'],
    ['a space', 'renters/a id.pdf'],
    ['a tab', 'renters/a\tid.pdf'],
    ['a newline', 'renters/a\nid.pdf'],
    ['a trailing newline', 'renters/id.pdf\n'],
    ['a NUL', 'renters/a\0id.pdf'],
    ['a non-ASCII character', 'renters/pièce.pdf'],
    ['a look-alike dot', 'renters/\uff0e\uff0e/id.pdf'],
    ['a character outside the allowlist', 'renters/a:id.pdf'],
  ])('refuses a path with %s', async (_what, path) => {
    await expectRefused(path)
  })

  it.each(['renters/8f1c/id-front.v2.pdf', 'a..b/c...d', 'file_1.PDF'])(
    'signs %s exactly as given',
    async (path) => {
      await expect((await load())(path)).resolves.toBe(SIGNED_URL)

      expect(storage.createSignedUrl.mock.calls).toEqual([[path, 300]])
    },
  )

  it('signs only paths that a URL leaves exactly as they are (property)', async () => {
    const createPrivateFileUrl = await load()
    const base = '/object/sign/private-files/'

    await fc.assert(
      fc.asyncProperty(anyPath, async (path) => {
        storage.createSignedUrl.mockClear()
        const refusal = await createPrivateFileUrl(path).then(
          () => null,
          (reason: unknown) => reason,
        )
        if (refusal !== null) {
          expect(refusal).toBeInstanceOf(Error)
          expect(storage.createSignedUrl).not.toHaveBeenCalled()
          return
        }
        expect(storage.createSignedUrl.mock.calls).toEqual([[path, 300]])
        const url = new URL(`http://127.0.0.1${base}${path}`)
        expect(url.href).toBe(`http://127.0.0.1${base}${path}`)
        expect(url.pathname).toBe(`${base}${path}`)
      }),
      { numRuns: 500 },
    )
  })

  it('signs every path made of allowed segments (property)', async () => {
    const createPrivateFileUrl = await load()

    await fc.assert(
      fc.asyncProperty(allowedPath, async (path) => {
        storage.createSignedUrl.mockClear()
        await createPrivateFileUrl(path)
        expect(storage.createSignedUrl.mock.calls).toEqual([[path, 300]])
      }),
    )
  })

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 3601])(
    'refuses a lifetime of %s seconds',
    async (expiresIn) => {
      await expectRefused(PATH, expiresIn)
    },
  )

  it.each([1, 3600])('accepts a lifetime of %s seconds', async (expiresIn) => {
    await (
      await load()
    )(PATH, expiresIn)

    expect(storage.createSignedUrl.mock.calls).toEqual([[PATH, expiresIn]])
  })

  it('is guarded by server-only', () => {
    const source = readFileSync(new URL('../../lib/storage/private-files.ts', import.meta.url), 'utf8')
    expect(source).toMatch(/^import ['"]server-only['"]/m)
  })
})
