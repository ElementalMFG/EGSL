import Link from 'next/link'
import { cn } from 'cn'
import { Badge } from '@/components/ui/badge'
import { TONES, type Tone } from '@/lib/design/tones'

// Every colour of app/globals.css, by the name that classes use: `background` is bg-background.
const COLOURS = [
  { title: 'Surfaces', names: ['background', 'card', 'popover', 'muted', 'secondary', 'accent', 'glow'] },
  { title: 'Text', names: ['foreground', 'muted-foreground', 'neon-purple-text'] },
  {
    title: 'Brand and buttons',
    names: ['brand', 'primary', 'primary-foreground'],
  },
  {
    title: 'Neon',
    names: ['neon-green', 'neon-cyan', 'neon-purple', 'neon-orange', 'neon-yellow', 'neon-pink'],
  },
  { title: 'Lines', names: ['border', 'input', 'ring'] },
  {
    title: 'Equipment accents',
    names: ['type-audio', 'type-video', 'type-lighting', 'type-rigging', 'type-staging', 'type-effects'],
  },
  { title: 'Status', names: ['success', 'warning', 'destructive', 'info'] },
]

export function ColourSamples() {
  return (
    <div className="flex flex-col gap-10">
      {COLOURS.map(({ title, names }) => (
        <div key={title} className="flex flex-col gap-4">
          <h3 className="text-lg">{title}</h3>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-7">
            {names.map((name) => (
              <li key={name} className="flex min-w-0 flex-col gap-2">
                <span
                  aria-hidden="true"
                  className="h-16 rounded-md border forced-color-adjust-none"
                  style={{ backgroundColor: `var(--${name})` }}
                />
                <span className="text-sm wrap-anywhere">{name}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

const GRADIENTS: { tone: Tone; title: string; use: string; href: string }[] = [
  { tone: 'neon', title: 'Neon', use: 'Titles, main button, staging and effects', href: '#buttons' },
  { tone: 'audio', title: 'Audio', use: 'Audio and video', href: '#types' },
  { tone: 'lighting', title: 'Lighting', use: 'Lighting and rigging', href: '#types' },
]

/** The three gradients as linked tiles, each leading to where it is used on this page. */
export function GradientSamples() {
  return (
    <div className="grid gap-6 md:grid-cols-3">
      {GRADIENTS.map(({ tone, title, use, href }) => (
        <Link
          key={tone}
          href={href}
          className={cn(
            TONES[tone].fill,
            TONES[tone].edge,
            'tile-glow text-primary-foreground flex min-h-36 flex-col items-center justify-center gap-1 rounded-lg p-6 text-center',
          )}
        >
          <span className="text-2xl font-bold">{title}</span>
          <span className="font-medium">{use}</span>
        </Link>
      ))}
    </div>
  )
}

const TEXT_STYLES = [
  { use: 'Home title', look: 'heading-gradient hero-title' },
  { use: 'Main heading of a page', look: 'heading-gradient text-6xl font-extrabold' },
  { use: 'Section of the home page', look: 'heading-gradient text-5xl font-bold' },
  { use: 'Heading of a section', look: 'heading-gradient text-4xl font-bold' },
  { use: 'Heading inside a section', look: 'heading-gradient text-2xl font-bold' },
  { use: 'Title of a card', look: 'text-2xl font-bold' },
  { use: 'First lines of a page', look: 'text-muted-foreground text-lg md:text-xl' },
  { use: 'Body text', look: 'text-base' },
  { use: 'Secondary text', look: 'text-muted-foreground text-base' },
  { use: 'Label or menu entry', look: 'text-sm font-medium' },
  { use: 'Small text, for hints', look: 'text-muted-foreground text-sm' },
]

export function TextSamples() {
  return (
    <ul className="flex flex-col">
      {TEXT_STYLES.map(({ use, look }) => (
        <li
          key={use}
          className="grid grid-cols-1 items-baseline gap-x-8 gap-y-1 border-b py-5 first:pt-0 md:grid-cols-[minmax(0,1fr)_18rem]"
        >
          <span className={cn('wrap-break-word', look)}>{use}</span>
          <span className="text-muted-foreground text-sm wrap-anywhere">{look}</span>
        </li>
      ))}
      <li className="grid items-baseline gap-x-8 gap-y-1 py-5 md:grid-cols-[minmax(0,1fr)_18rem]">
        <span>
          <Badge variant="outline">Smallest text</Badge>
        </span>
        <span className="text-muted-foreground text-sm">Badge, the only place for text-xs</span>
      </li>
    </ul>
  )
}
