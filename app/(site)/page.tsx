import { Suspense, type ComponentType, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import { cn } from 'cn'
import {
  ChevronDownIcon,
  ClapperboardIcon,
  PackageIcon,
  PaletteIcon,
  PhoneIcon,
  ProjectorIcon,
  SparklesIcon,
  SpeakerIcon,
  SpotlightIcon,
  TheaterIcon,
  ZapIcon,
} from 'lucide-react'
import { PhoneLink } from '@/components/blocks/contact-links'
import { OwnerTodo } from '@/components/blocks/owner-todo'
import { SectionHeading } from '@/components/blocks/section-heading'
import { TrussIcon } from '@/components/blocks/truss-icon'
import { PauseEffects } from '@/components/effects/pause-effects'
import { Reveal } from '@/components/effects/reveal'
import { SparkleScene } from '@/components/effects/sparkle-scene'
import { buttonVariants } from '@/components/ui/button'
import { homeContent } from '@/lib/content/home'
import { EQUIPMENT_TYPES, type EquipmentType } from '@/lib/design/equipment-type'
import { TONES } from '@/lib/design/tones'
import { CONFIRMED_NAME, CONFIRMED_TAGLINE } from '@/lib/settings/confirmed'
import { readPublicSettings } from '@/lib/settings/public-settings'

type Icon = ComponentType<{ className?: string; strokeWidth?: number; 'aria-hidden'?: 'true' }>

const TYPE_ICONS: Record<EquipmentType, Icon> = {
  audio: SpeakerIcon,
  lighting: SpotlightIcon,
  staging: TheaterIcon,
  video: ProjectorIcon,
  effects: SparklesIcon,
  rigging: TrussIcon,
  other: PackageIcon,
}

const SERVICE_ICONS: Record<string, Icon> = {
  'Equipment Rentals': PackageIcon,
  'Art Installations': PaletteIcon,
  'Event Production': ClapperboardIcon,
}

/** Buttons as large as the original's. */
const MAIN_BUTTON = cn(buttonVariants({ size: 'lg' }), 'px-8 text-lg font-bold')
const SECOND_BUTTON = cn(buttonVariants({ size: 'lg', variant: 'outline' }), 'px-8 text-lg font-bold')

const after = (ms: number) => ({ '--delay': `${ms}ms` }) as CSSProperties

/** The first line in the neon gradient, which runs over the letters only, and the rest from "&" in white. */
function TitleLines({ first, second }: { first: string; second: string }) {
  return (
    <>
      <span className={cn(TONES.neon.text, 'mx-auto block w-fit max-w-full')}>{first}</span>{' '}
      {second && <span className="block">{second}</span>}
    </>
  )
}

/** The name with its halo: three layers of the same words, of which only the heading is read out. */
function Title({ name }: { name: string }) {
  const split = name.indexOf('&')
  const lines =
    split > 0
      ? { first: name.slice(0, split).trim(), second: name.slice(split) }
      : { first: name, second: '' }
  const copy = 'hero-title absolute inset-x-0 top-0 -z-10 text-balance select-none'

  return (
    <>
      <div aria-hidden="true" data-copy className={cn(copy, 'title-breath')}>
        <TitleLines {...lines} />
      </div>
      {/* Under the gradient line only: white letters are readable on the full halo. */}
      <div aria-hidden="true" data-copy className={cn(copy, 'title-shade')}>
        <span className="mx-auto block w-fit max-w-full">{lines.first}</span>
      </div>
      <h1 className="hero-title">
        <TitleLines {...lines} />
      </h1>
    </>
  )
}

async function CurrentTitle() {
  const result = await readPublicSettings()
  return <Title name={result.ok ? result.settings.name : CONFIRMED_NAME} />
}

async function CurrentTagline() {
  const result = await readPublicSettings()
  return result.ok ? result.settings.tagline : CONFIRMED_TAGLINE
}

/** The number to call, or the owner's TODO. Nothing when the settings cannot be read. */
async function CurrentPhone() {
  const result = await readPublicSettings()
  if (!result.ok) return null
  const { phone } = result.settings
  return (
    <PhoneLink phone={phone} className={SECOND_BUTTON}>
      <PhoneIcon aria-hidden="true" /> {phone}
    </PhoneLink>
  )
}

function Hero() {
  return (
    // It starts behind the header, which is clear at the top of the page.
    <section className="relative isolate -mt-(--header-height) flex min-h-svh flex-col items-center px-4 pt-[calc(var(--header-height)+1.5rem)] pb-21 text-center">
      {/* The haze a second time, on this section only; it fades out where the next one starts. */}
      <div aria-hidden="true" className="haze pointer-events-none absolute inset-0 -z-20 mask-b-from-85%" />
      <SparkleScene />

      {/* Below the header: the foot of the hero can lie below the first screen. It is seen first, so the
          Tab key reaches it first. */}
      <div className="absolute top-0 right-0 h-[calc(var(--header-height)+5.125rem)]">
        <PauseEffects />
      </div>

      <div className="hero-words my-auto flex w-full flex-col items-center gap-6 md:gap-7">
        {/* Its limits leave room for the pause button beside it on a phone. */}
        <p
          className="arrive border-neon-green text-neon-green inline-flex max-w-[calc(100%-6.5rem)] items-center gap-2 rounded-full border-2 px-5 py-1.5 text-base font-semibold max-[22.5rem]:px-2 max-[22.5rem]:text-sm"
          style={after(100)}
        >
          <ZapIcon aria-hidden="true" className="size-4.5" />
          <span>Equipment Rentals</span>
        </p>

        <div className="arrive relative isolate w-full">
          <Suspense fallback={<Title name={CONFIRMED_NAME} />}>
            <CurrentTitle />
          </Suspense>
        </div>

        <p
          className="arrive text-muted-foreground max-w-3xl text-xl font-medium text-balance md:text-2xl"
          style={after(150)}
        >
          <Suspense fallback={CONFIRMED_TAGLINE}>
            <CurrentTagline />
          </Suspense>
        </p>

        <ul className="arrive flex flex-wrap justify-center gap-3 md:gap-4" style={after(220)}>
          {homeContent.facts.map((fact) => (
            <li key={fact} className="tint-panel edge-light rounded-md px-3 py-1.5 font-medium sm:px-4">
              {fact}
            </li>
          ))}
        </ul>

        <div
          className="arrive flex flex-col items-center justify-center gap-4 sm:flex-row md:gap-6"
          style={after(290)}
        >
          <Link href="/contact" className={cn(MAIN_BUTTON, 'max-sm:w-64')}>
            Contact us
          </Link>
          <a href="#equipment" className={cn(SECOND_BUTTON, 'max-sm:w-64')}>
            Explore Equipment
          </a>
        </div>

        <ul
          className="arrive grid w-full max-w-4xl grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:gap-6"
          style={after(360)}
        >
          {homeContent.stats.map(({ label, value }) => (
            <li
              key={label}
              className="group tint-panel edge-light flex flex-col items-center gap-1 rounded-md px-2 py-3.5 md:py-4"
            >
              <span className="duration-base flex min-h-9 items-center transition-[scale] ease-out motion-safe:group-hover:scale-105">
                {value === null ? (
                  <OwnerTodo what="number" className="max-lg:px-1.5 max-lg:text-xs" />
                ) : (
                  <span className="text-neon-green text-4xl leading-none font-black">{value}</span>
                )}
              </span>
              <span className="text-muted-foreground text-sm font-medium lg:text-base">{label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* It stands in the padding below the words, which so have their place before it arrives. */}
      <div className="arrive mt-5 -mb-16" style={after(400)}>
        {/* The link stands still and only its circle moves, so it is easy to press. The circle rests in the focus ring. */}
        <a href="#equipment" className="group relative block rounded-full">
          <span
            aria-hidden="true"
            className="cue tile-glow border-neon-green/60 text-neon-green hover:border-neon-green group-focus-visible:border-neon-green flex size-11 items-center justify-center rounded-full border-2 group-focus-visible:animate-none! before:-inset-px group-focus-visible:before:opacity-100"
          >
            <ChevronDownIcon className="size-6" />
          </span>
          <span className="sr-only">Scroll to the equipment</span>
        </a>
      </div>
    </section>
  )
}

function Section({ id, children }: { id: string; children: ReactNode }) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="mx-auto flex w-full max-w-[87.5rem] flex-col gap-10 px-4 py-19 text-center md:gap-12 md:px-8"
    >
      {children}
    </section>
  )
}

/** Section titles on the home page are larger than on the inner pages. */
const LARGE_TITLE = 'items-center text-center [&>h2]:text-5xl'

/** A link where there is a page to lead to, and otherwise the same tile or card without one. */
function MaybeLink({ href, className, children }: { href?: string; className: string; children: ReactNode }) {
  return href ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  )
}

function EquipmentTile({ type, href }: { type: EquipmentType; href?: string }) {
  const { label, tone } = EQUIPMENT_TYPES[type]
  const look = TONES[tone ?? 'neon']
  const TypeIcon = TYPE_ICONS[type]

  return (
    <MaybeLink
      href={href}
      className={cn(
        look.fill,
        look.edge,
        'tile-glow text-primary-foreground flex h-full flex-col items-center gap-2.5 rounded-lg border-2 border-transparent bg-origin-border px-4 py-5 before:-inset-px',
      )}
    >
      <TypeIcon aria-hidden="true" strokeWidth={1.75} className="size-11" />
      {/* The original's short name; elsewhere this type is "Staging and structures". */}
      <span className="text-lg leading-tight font-bold">{type === 'staging' ? 'Staging' : label}</span>
    </MaybeLink>
  )
}

function ServiceCard({ title, text, href }: { title: string; text?: string; href?: string }) {
  const ServiceIcon = SERVICE_ICONS[title] ?? SparklesIcon

  return (
    <MaybeLink
      href={href}
      className={cn(
        TONES.audio.edge,
        'group card-glow from-muted to-background flex h-full flex-col items-center gap-3 rounded-md bg-linear-135 px-4 py-9 [--grow:1.05] md:px-2 lg:px-10 forced-colors:bg-none',
      )}
    >
      <ServiceIcon aria-hidden="true" strokeWidth={1.5} className="text-neon-purple-text mb-2 size-14" />
      <h3 className="group-hover:text-neon-purple-text duration-base transition-colors ease-out">{title}</h3>
      {text && <p className="text-muted-foreground text-pretty">{text}</p>}
    </MaybeLink>
  )
}

/** The original home page: its sections, order and proportions, with confirmed facts only (FR-017). */
export default function HomePage() {
  return (
    <>
      <Hero />

      <Section id="equipment">
        <SectionHeading id="equipment-title" title="Our Equipment" className={LARGE_TITLE} />
        <Reveal as="ul" className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {homeContent.tiles.map((tile) => (
            <li key={tile.type}>
              <EquipmentTile {...tile} />
            </li>
          ))}
        </Reveal>
      </Section>

      <div className="divider-glow" />

      <Section id="services">
        <SectionHeading id="services-title" title="Our Services" tone="audio" className={LARGE_TITLE} />
        <Reveal as="ul" className="grid gap-6 md:grid-cols-3 lg:gap-8">
          {homeContent.services.map((service) => (
            <li key={service.title}>
              <ServiceCard {...service} />
            </li>
          ))}
        </Reveal>
      </Section>

      <div className="divider-glow" />

      <Section id="contact">
        <h2 id="contact-title" className="text-5xl">
          Ready to Get Started?
        </h2>
        <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:gap-6">
          <Link href="/contact" className={MAIN_BUTTON}>
            Contact us
          </Link>
          <Suspense>
            <CurrentPhone />
          </Suspense>
        </div>
      </Section>
    </>
  )
}
