import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { SectionHeading } from '@/components/blocks/section-heading'
import { EQUIPMENT_TYPES } from '@/lib/design/equipment-type'
import { TONES } from '@/lib/design/tones'

import { build, CONTRACT, declarations, GRADIENTS, read } from './css'

// 002 T044 (FR-019, data-model.md Tone and EquipmentType): the three tones and who wears them. Class names
// are followed through Tailwind to the colours they give.

const source = declarations(read('app/globals.css'))
const NAMES = ['neon', 'audio', 'lighting'] as const
/** The colour of the edge and glow: the first colour of the tone's gradient. */
const EDGES = { neon: 'neon-green', audio: 'neon-purple', lighting: 'neon-orange' } as const

const hexes = (value: string, seen = 0): string[] =>
  seen > 5
    ? []
    : [...value.matchAll(/#[0-9a-f]{6}|var\(--([\w-]+)\)/gi)].flatMap(([found, name]) =>
        name
          ? hexes(
              source.find((d) => d.property === `--${name}`)?.value ??
                source.find((d) => d.property === `--${name.replace(/^color-/, '')}`)?.value ??
                '',
              seen + 1,
            )
          : [found.toLowerCase()],
      )

/** What these classes set, without the fallback for forced colours. */
async function given(classes: string, property: string) {
  const built = declarations(await build(classes.split(/\s+/)))
  return built
    .filter((d) => d.property === property && d.path.some((p) => p.startsWith('.')))
    .filter((d) => !d.path.some((p) => p.includes('forced-colors')))
    .map((d) => d.value)
}
const gradientOf = async (classes: string) =>
  (await given(classes, 'background-image')).filter((value) => value !== 'none').flatMap((v) => hexes(v))

const ends = (tone: keyof typeof GRADIENTS) => GRADIENTS[tone].map((name) => CONTRACT.get(name))

describe('TONES', () => {
  it('has neon, audio and lighting', () => {
    expect(Object.keys(TONES).toSorted()).toEqual([...NAMES].toSorted())
  })

  it.each(NAMES)('%s fills with its gradient', async (tone) => {
    expect(await gradientOf(TONES[tone].fill)).toEqual(ends(tone))
    expect(await given(TONES[tone].fill, 'background-clip')).not.toContain('text')
  })

  it.each(NAMES)('%s shows its gradient through letters', async (tone) => {
    expect(await gradientOf(TONES[tone].text)).toEqual(ends(tone))
    expect(await given(TONES[tone].text, 'background-clip')).toContain('text')
  })

  it.each(NAMES)('%s gives --edge its own colour', async (tone) => {
    const values = await given(TONES[tone].edge, '--edge')
    expect(values.flatMap((value) => hexes(value))).toEqual([CONTRACT.get(EDGES[tone])])
  })

  it('writes every class out whole, so that Tailwind finds it', () => {
    const code = read('lib/design/tones.ts')
    for (const { fill, text, edge } of Object.values(TONES)) {
      for (const name of [fill, text, edge].flatMap((classes) => classes.split(/\s+/))) {
        expect(code).toContain(name)
      }
    }
  })
})

// Their names and tones are in tests/blocks/blocks.test.tsx.
describe('equipment types', () => {
  it.each([
    ['audio', 'type-audio'],
    ['video', 'type-video'],
    ['lighting', 'type-lighting'],
    ['rigging', 'type-rigging'],
    ['staging', 'type-staging'],
    ['effects', 'type-effects'],
    ['other', 'muted-foreground'],
  ] as const)('%s has text in %s', async (type, token) => {
    expect((await given(EQUIPMENT_TYPES[type].accent, 'color')).flatMap((v) => hexes(v))).toEqual([
      CONTRACT.get(token),
    ])
  })
})

describe('SectionHeading', () => {
  const lettersOf = (props: Parameters<typeof SectionHeading>[0]) => {
    const markup = renderToStaticMarkup(createElement(SectionHeading, props))
    return gradientOf(/<h2[^>]*class="([^"]*)"/.exec(markup)?.[1] ?? '')
  }

  it.each(NAMES)('takes the %s tone', async (tone) => {
    expect(await lettersOf({ title: 'Sample', tone })).toEqual(ends(tone))
  })

  it('is neon unless told otherwise', async () => {
    expect(await lettersOf({ title: 'Sample' })).toEqual(ends('neon'))
  })
})
