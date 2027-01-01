import { describe, expect, it, vi } from 'vitest'

import RootLayout, { metadata } from '@/app/layout'

import { declarations, read } from './css'

// 002 T039 (FR-008, FR-017, research R1): Inter alone, and the title template.

const fonts = vi.hoisted(() => new Map<string, { variable?: string; weight?: unknown }>())

vi.mock('next/font/google', () => {
  const font = (name: string) => (options: { variable?: string; weight?: unknown }) => {
    fonts.set(name, options)
    return { variable: `class${options.variable}`, className: name, style: { fontFamily: name } }
  }
  // Orbitron is mocked too, so that the old layout loads and fails on what it must no longer do.
  return Object.fromEntries(['Orbitron', 'Inter'].map((name) => [name, font(name)]))
})

describe('root layout', () => {
  it('titles every page "<page> | E.G. Sound & Lighting"', () => {
    expect(metadata.title).toMatchObject({ template: '%s | E.G. Sound & Lighting' })
  })

  it('loads Inter and nothing else, in every weight', () => {
    expect([...fonts.keys()]).toEqual(['Inter'])
    // Without a weight it is the variable typeface, which has the 900 of the home title.
    expect(fonts.get('Inter')?.weight ?? 'variable').toBe('variable')
  })

  it('uses Inter for headings and for text', () => {
    const variable = fonts.get('Inter')?.variable
    expect(variable, 'Inter is not loaded with a CSS variable').toBeDefined()
    expect(JSON.stringify(RootLayout({ children: null, params: Promise.resolve({}) }))).toContain(
      `class${variable}`,
    )
    const theme = declarations(read('app/globals.css')).filter((d) => d.path[0]!.startsWith('@theme'))
    const typeface = (property: string) => theme.find((d) => d.property === property)?.value
    expect(typeface('--font-sans')).toContain(`var(${variable})`)
    // A typeface of its own for headings is not needed; where the name stays, it is Inter too.
    const heading = typeface('--font-heading')
    if (heading !== 'var(--font-sans)') expect(heading ?? `var(${variable})`).toContain(`var(${variable})`)
  })
})
