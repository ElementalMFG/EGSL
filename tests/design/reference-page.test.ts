import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Metadata } from 'next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 002 T009 (FR-010, research R8): the pages under app/design exist only with ENABLE_REFERENCE_PAGE=1.

const DESIGN = fileURLToPath(new URL('../../app/design', import.meta.url))
const FILES = readdirSync(DESIGN, { recursive: true, encoding: 'utf8' })
const PAGES = FILES.filter((file) => /(^|\/)page\.tsx$/.test(file))
const LAYOUTS = FILES.filter((file) => /(^|\/)layout\.tsx$/.test(file))
const NOT_FOUND = { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }

interface PageModule {
  default: (props: object) => unknown
  metadata?: Metadata
}

interface LayoutModule {
  default: (props: object) => unknown
}

// A frame that is not guarded would ask for them, and nothing here may need a database.
vi.mock('@/lib/settings/public-settings', () => ({ readPublicSettings: () => Promise.resolve({}) }))

// The configuration is read once, on import, so each case sets it first and imports afresh.
function configure(reference: string) {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'publishable-fake')
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000')
  vi.stubEnv('SUPABASE_SECRET_KEY', 'server-fake')
  vi.stubEnv('AUTH_HASH_KEY', 'hash-fake-'.repeat(4))
  vi.stubEnv('JOBS_SECRET', 'jobs-fake-'.repeat(4))
  vi.stubEnv('ENABLE_REFERENCE_PAGE', reference)
}

const loadSwitch = () => import('@/lib/design/reference-page')
const loadPage = (file: string): Promise<PageModule> => import(/* @vite-ignore */ join(DESIGN, file))
const render = async (page: PageModule) =>
  page.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) })

beforeEach(() => vi.resetModules())
afterEach(() => vi.unstubAllEnvs())

describe('assertReferencePage', () => {
  it('answers "not found" without the switch', async () => {
    configure('')
    const { assertReferencePage } = await loadSwitch()
    expect(assertReferencePage).toThrow(expect.objectContaining(NOT_FOUND))
  })

  it('returns with the switch set to 1', async () => {
    configure('1')
    const { assertReferencePage } = await loadSwitch()
    expect(assertReferencePage).not.toThrow()
  })
})

// Loading a whole page afresh takes seconds on a busy machine.
describe('pages under app/design', { timeout: 30_000 }, () => {
  it('are found', () => {
    expect(PAGES).toContain('page.tsx')
    expect(LAYOUTS).toContain('admin/layout.tsx')
  })

  it.each(PAGES)('%s is not found without the switch', async (file) => {
    configure('')
    await expect(render(await loadPage(file))).rejects.toMatchObject(NOT_FOUND)
  })

  // The layout of a page that is "not found" is sent along with it.
  it.each(LAYOUTS)('%s adds nothing to a page without the switch', async (file) => {
    configure('')
    const { default: Layout } = (await import(/* @vite-ignore */ join(DESIGN, file))) as LayoutModule
    const contents = 'The contents of the page'
    const shown = await Promise.resolve()
      .then(() => Layout({ children: contents, params: Promise.resolve({}) }))
      .catch((error: unknown) => error)
    if (shown !== contents) expect(shown).toMatchObject(NOT_FOUND)
  })

  it('are all kept out of search engines by the layout', async () => {
    configure('')
    const { metadata } = await import('@/app/design/layout')
    expect(metadata.robots).toEqual({ index: false, follow: false })
    for (const file of PAGES) {
      expect((await loadPage(file)).metadata?.robots, `${file} overrides robots`).toBeUndefined()
    }
  })

  it('keep the site title template for the pages below', async () => {
    const { metadata } = await import('@/app/design/layout')
    expect(metadata.title).toMatchObject({ template: '%s | E.G. Sound & Lighting' })
  })
})
