import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

// 002 T055 (FR-027): everyone who opens the repository gets the same formatter and lint in the editor.

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (file: string): unknown => JSON.parse(readFileSync(`${ROOT}${file}`, 'utf8'))

describe('shared editor settings', () => {
  it.each(['.vscode/settings.json', '.vscode/extensions.json'])('git keeps %s', (file) => {
    // 0 means ignored, 1 means not ignored, anything else is an error. --no-index also judges tracked files.
    const { status } = spawnSync('git', ['check-ignore', '--no-index', '--quiet', file], { cwd: ROOT })
    expect(status).toBe(1)
  })

  it('format on save with the Prettier of the repository', () => {
    expect(read('.vscode/settings.json')).toMatchObject({
      'editor.defaultFormatter': 'esbenp.prettier-vscode',
      'editor.formatOnSave': true,
    })
  })

  it('recommend the Prettier and ESLint extensions', () => {
    expect(read('.vscode/extensions.json')).toMatchObject({
      recommendations: expect.arrayContaining(['esbenp.prettier-vscode', 'dbaeumer.vscode-eslint']),
    })
  })
})
