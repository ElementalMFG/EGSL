// The three colour tones of the site: specs/002 data-model.md Tone, contracts/design-tokens.md.

export type Tone = 'neon' | 'audio' | 'lighting'

/**
 * `fill` paints the gradient, `text` shows it through large letters, `edge` sets the colour of edges and
 * glows. Class names are written out whole, so that Tailwind finds them.
 */
export const TONES: Record<Tone, { fill: string; text: string; edge: string }> = {
  neon: {
    fill: 'gradient-neon',
    text: 'gradient-neon gradient-text',
    edge: '[--edge:var(--color-neon-green)]',
  },
  audio: {
    fill: 'gradient-audio',
    text: 'gradient-audio gradient-text',
    edge: '[--edge:var(--color-neon-purple)]',
  },
  lighting: {
    fill: 'gradient-lighting',
    text: 'gradient-lighting gradient-text',
    edge: '[--edge:var(--color-neon-orange)]',
  },
}

export type Accent = 'green' | 'cyan' | 'purple' | 'orange'

/** The single neon colours, for number tiles and steps. Purple text has its own lighter shade. */
export const ACCENTS: Record<Accent, { text: string; edge: string }> = {
  green: { text: 'text-neon-green', edge: '[--edge:var(--color-neon-green)]' },
  cyan: { text: 'text-neon-cyan', edge: '[--edge:var(--color-neon-cyan)]' },
  purple: { text: 'text-neon-purple-text', edge: '[--edge:var(--color-neon-purple)]' },
  orange: { text: 'text-neon-orange', edge: '[--edge:var(--color-neon-orange)]' },
}
