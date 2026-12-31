import { Badge } from '@/components/ui/badge'

// Every colour of app/globals.css, by the name that classes use: `background` is bg-background.
const COLOURS = [
  { title: 'Surfaces', names: ['background', 'card', 'popover', 'muted', 'secondary', 'accent', 'glow'] },
  { title: 'Text and headings', names: ['foreground', 'muted-foreground', 'heading-from', 'heading-to'] },
  {
    title: 'Brand and buttons',
    names: ['brand', 'brand-deep', 'primary', 'primary-foreground', 'primary-from', 'primary-to'],
  },
  { title: 'Lines', names: ['border', 'input', 'ring'] },
  {
    title: 'Equipment accents',
    names: ['type-audio', 'type-lighting', 'type-staging', 'type-video', 'type-effects'],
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
                  className="h-16 rounded-lg border forced-color-adjust-none"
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

const TEXT_STYLES = [
  { use: 'Main heading of a page', look: 'font-heading heading-gradient text-5xl font-bold uppercase' },
  { use: 'Heading of a section', look: 'font-heading heading-gradient text-4xl font-bold' },
  { use: 'Heading inside a section', look: 'font-heading heading-gradient text-2xl font-bold' },
  { use: 'Title of a card', look: 'font-heading text-lg font-bold' },
  { use: 'First lines of a page', look: 'text-muted-foreground text-lg' },
  { use: 'Body text', look: 'text-base' },
  { use: 'Secondary text', look: 'text-muted-foreground text-base' },
  { use: 'Small text, for hints', look: 'text-muted-foreground text-sm' },
]

export function TextSamples() {
  return (
    <ul className="flex flex-col">
      {TEXT_STYLES.map(({ use, look }) => (
        <li
          key={use}
          className="grid items-baseline gap-x-8 gap-y-1 border-b py-5 first:pt-0 md:grid-cols-[1fr_18rem]"
        >
          <span className={look}>{use}</span>
          <span className="text-muted-foreground text-sm wrap-anywhere">{look}</span>
        </li>
      ))}
      <li className="grid items-baseline gap-x-8 gap-y-1 py-5 md:grid-cols-[1fr_18rem]">
        <span>
          <Badge variant="outline">Smallest text</Badge>
        </span>
        <span className="text-muted-foreground text-sm">Badge, the only place for text-xs</span>
      </li>
    </ul>
  )
}
