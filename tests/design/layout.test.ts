import { describe, expect, it, vi } from 'vitest'

import RootLayout, { metadata } from '@/app/layout'

import { declarations, read } from './css'

// 002 T006 (FR-017, research R1): the typefaces and the title template.

const fonts = vi.hoisted(() => new Map<string, { variable?: string }>())

vi.mock('next/font/google', () => {
  const font = (name: string) => (options: { variable?: string }) => {
    fonts.set(name, options)
    return { variable: `class${options.variable}`, className: name, style: { fontFamily: name } }
  }
  // Geist is mocked too, so that the starter layout loads and fails on what it lacks.
  return Object.fromEntries(['Orbitron', 'Inter', 'Geist', 'Geist_Mono'].map((name) => [name, font(name)]))
})

describe('root layout', () => {
  it('titles every page "<page> | E.G. Sound & Lighting"', () => {
    expect(metadata.title).toMatchObject({ template: '%s | E.G. Sound & Lighting' })
  })

  it.each([
    ['Orbitron', '--font-heading'],
    ['Inter', '--font-sans'],
  ])('loads %s and uses it for %s', (name, themeProperty) => {
    const variable = fonts.get(name)?.variable
    expect(variable, `${name} is not loaded with a CSS variable`).toBeDefined()

    const theme = declarations(read('app/globals.css')).find(
      (d) => d.property === themeProperty && d.path[0]!.startsWith('@theme'),
    )
    expect(theme?.value).toContain(`var(${variable})`)
    expect(JSON.stringify(RootLayout({ children: null, params: Promise.resolve({}) }))).toContain(
      `class${variable}`,
    )
  })
})
