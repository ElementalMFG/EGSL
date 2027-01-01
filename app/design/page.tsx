import type { ReactNode } from 'react'
import {
  ArrowRightIcon,
  AudioLinesIcon,
  BoxIcon,
  CalendarIcon,
  CircleAlertIcon,
  InfoIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
  TrendingUpIcon,
  UsersIcon,
} from 'lucide-react'
import Link from 'next/link'
import { ContactBand } from '@/components/blocks/contact-band'
import { EquipmentTypeBadge } from '@/components/blocks/equipment-type-badge'
import { FilterPanel } from '@/components/blocks/filter-panel'
import { ImageWithFallback } from '@/components/blocks/image-with-fallback'
import { Logo } from '@/components/blocks/logo'
import { Notice } from '@/components/blocks/notice'
import { OwnerTodo } from '@/components/blocks/owner-todo'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { SectionHeading } from '@/components/blocks/section-heading'
import { StatTile } from '@/components/blocks/stat-tile'
import { StepIndicator } from '@/components/blocks/step-indicator'
import { Reveal } from '@/components/effects/reveal'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { Field, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '@/components/ui/navigation-menu'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { TONES } from '@/lib/design/tones'
import { EQUIPMENT_TYPES, type EquipmentType } from '@/lib/design/equipment-type'
import { assertReferencePage } from '@/lib/design/reference-page'
import type { PublicSettings } from '@/lib/settings/public-settings'
import { ChoiceSamples, FieldSamples } from './form-samples'
import { ColourSamples, GradientSamples, TextSamples } from './look-samples'
import { PressMenu } from './menu-sample'
import { ArrivalSample } from './motion-samples'
import { ToastSamples } from './toast-samples'

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string
  title: string
  intro: string
  children?: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="border-neon-green/20 flex flex-col gap-8 border-t py-14">
      <SectionHeading id={id} title={title} description={intro} />
      {children}
    </section>
  )
}

function Sample({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h3 className="text-lg">{title}</h3>
      {children}
    </div>
  )
}

const LEVELS = [
  { variant: 'default', name: 'Main' },
  { variant: 'outline', name: 'Second' },
  { variant: 'ghost', name: 'Third' },
  { variant: 'link', name: 'Link' },
  { variant: 'destructive', name: 'Delete' },
] as const

const TABS = ['First', 'Second', 'Third']

const ROWS = [
  { name: 'Sample row one', state: 'Ready', note: 'A short note' },
  { name: 'Sample row two', state: 'Waiting', note: 'Another short note' },
  { name: 'Sample row three', state: 'Ready', note: 'One more short note' },
]

const TYPES = Object.keys(EQUIPMENT_TYPES) as EquipmentType[]

const STEPS = ['First step', 'Second step', 'Third step', 'Last step']

const MANY_STEPS = ['Dates', 'Equipment', 'Accommodations', 'Contact', 'Review', 'Finish']

const COLUMNS = [
  { key: 'name', label: 'Name' },
  { key: 'type', label: 'Type' },
  { key: 'state', label: 'State' },
  { key: 'note', label: 'Note' },
]

const EQUIPMENT_ROWS = [
  {
    id: 'one',
    name: 'Sample item one',
    type: <EquipmentTypeBadge type="audio" />,
    state: 'Ready',
    note: 'A short note',
  },
  {
    id: 'two',
    name: 'Sample item two',
    type: <EquipmentTypeBadge type="lighting" />,
    state: 'Waiting',
    note: 'A longer note, which runs over more than one line on a phone',
  },
  {
    id: 'three',
    name: 'Sample item three',
    type: <EquipmentTypeBadge type="staging" />,
    state: 'Ready',
    note: 'One more short note',
  },
]

const WIDE_COLUMNS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh'].map((name) => ({
  key: name,
  label: `${name} column`,
}))

const WIDE_ROWS = ['one', 'two'].map((id) => ({
  id,
  ...Object.fromEntries(WIDE_COLUMNS.map(({ key }) => [key, `Sample ${id}`])),
}))

// No phone number: the owner has not given one, and samples do not invent any.
const SAMPLE_SETTINGS: PublicSettings = {
  name: 'Sample name',
  tagline: 'Sample tagline',
  phone: null,
  email: null,
  facebook: null,
  instagram: null,
}

export default function DesignPage() {
  assertReferencePage()

  return (
    <main>
      <header className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 md:px-8 md:py-32">
        <Badge variant="outline">Sample content only</Badge>
        <h1 className="heading-gradient">Reference</h1>
        <p className="text-muted-foreground max-w-prose">
          Every building block of the site, in each of its states. Point at them, press them and move through
          them with the Tab key.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button size="lg">
            Main button <ArrowRightIcon aria-hidden="true" />
          </Button>
          <Button size="lg" variant="outline">
            Second button
          </Button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 md:px-8">
        <Section id="colours" title="Colours" intro="The named set. Nothing on the site uses another colour.">
          <ColourSamples />
        </Section>

        <Section
          id="gradients"
          title="Gradients"
          intro="Three, each for its own kind of equipment. The tiles grow and glow when pointed at or focused."
        >
          <GradientSamples />
        </Section>

        <Section id="text" title="Text styles" intro="One typeface, Inter, with very heavy titles.">
          <TextSamples />
        </Section>

        <Section
          id="headings"
          title="Section headings"
          intro="The heading of every part of a page, such as this one, with a line below it if it needs one."
        >
          <div className="grid gap-10 md:grid-cols-2">
            <SectionHeading title="Sample section heading" description="A sample line below the heading." />
            <SectionHeading
              level={3}
              title="Smaller sample heading"
              description="For a part inside a section."
            />
            <SectionHeading tone="audio" title="Sample in audio" description="For audio and video." />
            <SectionHeading
              tone="lighting"
              title="Sample in lighting"
              description="For lighting and rigging."
            />
          </div>
        </Section>

        <Section id="buttons" title="Buttons" intro="One main button for each view. The others are quieter.">
          <div className="grid gap-8 md:grid-cols-2">
            <Sample title="Levels">
              <div className="flex flex-wrap gap-3">
                {LEVELS.map(({ variant, name }) => (
                  <Button key={variant} variant={variant}>
                    {name}
                  </Button>
                ))}
              </div>
            </Sample>
            <Sample title="Disabled">
              <div className="flex flex-wrap gap-3">
                {LEVELS.map(({ variant, name }) => (
                  <Button key={variant} variant={variant} disabled>
                    {name}
                  </Button>
                ))}
              </div>
            </Sample>
            <Sample title="Sizes">
              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg">Large</Button>
                <Button>Default</Button>
                <Button size="sm">Small</Button>
              </div>
            </Sample>
            <Sample title="Icon only">
              <div className="flex flex-wrap items-center gap-3">
                <Button size="icon" aria-label="Add a sample">
                  <PlusIcon aria-hidden="true" />
                </Button>
                <Button size="icon" variant="outline" aria-label="Search the samples">
                  <SearchIcon aria-hidden="true" />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Filter the samples">
                  <SlidersHorizontalIcon aria-hidden="true" />
                </Button>
              </div>
            </Sample>
          </div>
        </Section>

        <Section id="badges" title="Badges" intro="Short labels. The only place for the smallest text.">
          <div className="flex flex-wrap items-center gap-3">
            <Badge>Main</Badge>
            <Badge variant="secondary">Second</Badge>
            <Badge variant="outline">Outlined</Badge>
            <Badge variant="ghost">Quiet</Badge>
            <Badge variant="destructive">
              <CircleAlertIcon aria-hidden="true" /> Problem
            </Badge>
            <Badge variant="outline" render={<a href="#badges" />}>
              Outlined link
            </Badge>
            <Badge variant="link" render={<a href="#badges" />}>
              Plain link
            </Badge>
            <OwnerTodo what="a sample of a missing fact" />
          </div>
        </Section>

        <Section
          id="types"
          title="Equipment types"
          intro="Each type has its own icon. Types share colours, so the name is always shown."
        >
          <div className="flex flex-wrap gap-3">
            {TYPES.map((type) => (
              <EquipmentTypeBadge key={type} type={type} />
            ))}
          </div>
        </Section>

        <Section
          id="cards"
          title="Cards"
          intro="Cards that lead somewhere grow and glow when pointed at or focused."
        >
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { title: 'Lights up', Icon: LightbulbIcon, edge: TONES.neon.edge, text: 'text-neon-green' },
              {
                title: 'Lights up too',
                Icon: AudioLinesIcon,
                edge: TONES.audio.edge,
                text: 'text-neon-purple-text',
              },
            ].map(({ title, Icon, edge, text }) => (
              <Card key={title} className={`card-glow ${edge}`}>
                <CardHeader>
                  <Icon aria-hidden="true" className={`${text} mb-2 size-8`} />
                  <CardTitle render={<h3 />}>{title}</CardTitle>
                  <CardDescription>Sample text about what is behind this card.</CardDescription>
                </CardHeader>
                <CardFooter className="mt-auto">
                  <a href="#cards" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                    Open {title.toLowerCase()}
                  </a>
                </CardFooter>
              </Card>
            ))}
            <Card>
              <CardHeader>
                <CardTitle render={<h3 />}>Stays calm</CardTitle>
                <CardDescription>For content that leads nowhere.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Separator />
                <p>Sample content below a line.</p>
              </CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader>
              <CardTitle render={<h3 />}>Sample reservations</CardTitle>
              <CardDescription>
                With buttons beside the title, or below it where there is no room.
              </CardDescription>
              <CardAction>
                <Button variant="outline">Card one</Button>
                <Button variant="outline">Card two</Button>
              </CardAction>
            </CardHeader>
          </Card>
        </Section>

        <Section
          id="stats"
          title="Stat tiles"
          intro="One number each, and what it counts. A page shows four, each in its own colour."
        >
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            <StatTile label="Sample in green" value="1,234" icon={CalendarIcon} />
            <StatTile label="Sample in cyan" value="56" icon={UsersIcon} accent="cyan" />
            <StatTile label="Sample in purple" value="78" icon={BoxIcon} accent="purple" />
            <StatTile label="Sample in orange" value="90" icon={TrendingUpIcon} accent="orange" />
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
            <StatTile label="Sample count" value="12" hint="A sample hint" />
          </div>
        </Section>

        <Section
          id="images"
          title="Images"
          intro="When a photo cannot be loaded, a stand-in of the same shape takes its place."
        >
          <div className="grid gap-6 sm:grid-cols-2">
            <ImageWithFallback
              src="/samples/photo.svg"
              alt="Sample photo"
              width={1200}
              height={800}
              className="w-full rounded-md border"
            />
            <ImageWithFallback
              src="/samples/missing.png"
              alt="Sample missing photo"
              width={1200}
              height={800}
              className="w-full rounded-md border"
            />
          </div>
        </Section>

        <Section id="fields" title="Form fields" intro="Every field has a label. Errors say how to fix them.">
          <FieldSamples />
          <ChoiceSamples />
        </Section>

        <Section
          id="steps"
          title="Step indicator"
          intro="Where the visitor is in a longer task. On a phone only the current step shows its name."
        >
          <Sample title="Six steps, one with a long name">
            <StepIndicator label="Long sample task" steps={MANY_STEPS} current={3} />
          </Sample>
          <Sample title="On the way">
            <StepIndicator label="Sample steps" steps={STEPS} current={3} />
          </Sample>
          <div className="grid gap-8 md:grid-cols-2">
            <Sample title="At the start">
              <StepIndicator label="Steps at the start" steps={STEPS.slice(0, 3)} current={1} />
            </Sample>
            <Sample title="At the end">
              <StepIndicator label="Steps at the end" steps={STEPS.slice(0, 3)} current={3} />
            </Sample>
          </div>
        </Section>

        <Section
          id="filters"
          title="Filter panel"
          intro="It says how many filters are on. With none, there is nothing to clear."
        >
          <div className="grid items-start gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[
              { title: 'Sample filter panel', count: 2 },
              { title: 'Unused filter panel', count: 0 },
            ].map(({ title, count }) => (
              <FilterPanel key={title} level={3} title={title} count={count} clearHref="/design#filters">
                <FieldSet>
                  <FieldLegend variant="label">Sample choices</FieldLegend>
                  {['One', 'Two', 'Three', 'None left'].map((name, index) => {
                    const id = `filter-${count}-${index}`
                    const disabled = index === 3
                    return (
                      <Field key={name} orientation="horizontal" data-disabled={disabled || undefined}>
                        <Checkbox id={id} defaultChecked={index < count} disabled={disabled} />
                        <FieldLabel htmlFor={id}>{name}</FieldLabel>
                      </Field>
                    )
                  })}
                </FieldSet>
              </FilterPanel>
            ))}
          </div>
        </Section>

        <Section id="switching" title="Tabs and toggles" intro="The lit line marks what is chosen.">
          <div className="grid gap-10 md:grid-cols-2">
            {(['default', 'line'] as const).map((variant) => (
              <Sample key={variant} title={variant === 'default' ? 'Tabs in a frame' : 'Tabs on a line'}>
                <Tabs defaultValue="First">
                  <TabsList variant={variant} aria-label={`Sample tabs, ${variant}`}>
                    {TABS.map((tab) => (
                      <TabsTrigger key={tab} value={tab} disabled={tab === 'Third'}>
                        {tab}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  {TABS.map((tab) => (
                    <TabsContent key={tab} value={tab}>
                      {tab} sample panel.
                    </TabsContent>
                  ))}
                </Tabs>
              </Sample>
            ))}
            <Sample title="Choose one">
              <ToggleGroup variant="outline" defaultValue={['grid']} aria-label="Sample view">
                <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
                <ToggleGroupItem value="list">List</ToggleGroupItem>
                <ToggleGroupItem value="off" disabled>
                  Disabled
                </ToggleGroupItem>
              </ToggleGroup>
            </Sample>
            <Sample title="Choose several, joined">
              <ToggleGroup
                variant="outline"
                spacing={0}
                multiple
                defaultValue={['a', 'c']}
                aria-label="Sample filters"
              >
                <ToggleGroupItem value="a">One</ToggleGroupItem>
                <ToggleGroupItem value="b">Two</ToggleGroupItem>
                <ToggleGroupItem value="c">Three</ToggleGroupItem>
              </ToggleGroup>
            </Sample>
            <Sample title="Vertical tabs">
              <Tabs defaultValue="First" orientation="vertical">
                <TabsList variant="line" aria-label="Sample vertical tabs">
                  {TABS.map((tab) => (
                    <TabsTrigger key={tab} value={tab}>
                      {tab}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {TABS.map((tab) => (
                  <TabsContent key={tab} value={tab}>
                    {tab} sample panel.
                  </TabsContent>
                ))}
              </Tabs>
            </Sample>
            <Sample title="Vertical toggles">
              <ToggleGroup
                variant="outline"
                orientation="vertical"
                defaultValue={['top']}
                aria-label="Sample vertical toggles"
              >
                <ToggleGroupItem value="top">Top</ToggleGroupItem>
                <ToggleGroupItem value="bottom">Bottom</ToggleGroupItem>
              </ToggleGroup>
            </Sample>
          </div>
        </Section>

        <Section id="accordion" title="Accordion" intro="Questions that open one at a time.">
          <Accordion defaultValue={['one']} className="max-w-3xl">
            <AccordionItem value="one">
              <AccordionTrigger>First sample question?</AccordionTrigger>
              <AccordionContent>
                A sample answer, with <a href="#accordion">a sample link</a> inside it.
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="two">
              <AccordionTrigger>
                Second sample question, long enough to run over two lines on a phone?
              </AccordionTrigger>
              <AccordionContent>Another sample answer.</AccordionContent>
            </AccordionItem>
            <AccordionItem value="three" disabled>
              <AccordionTrigger>Disabled sample question</AccordionTrigger>
              <AccordionContent>Not reachable.</AccordionContent>
            </AccordionItem>
          </Accordion>
        </Section>

        <Section id="menu" title="Menu" intro="The parts of the site menu, with sample entries.">
          <PressMenu>
            <NavigationMenuList className="flex-wrap justify-start">
              {['Sample one', 'Sample two'].map((name) => (
                <NavigationMenuItem key={name}>
                  <NavigationMenuTrigger>{name}</NavigationMenuTrigger>
                  <NavigationMenuContent>
                    <ul className="w-72">
                      {['First page', 'Second page', 'Third page'].map((page) => (
                        <li key={page}>
                          <NavigationMenuLink href="#menu">
                            <span>
                              <span className="block font-medium">{page}</span>
                              <span className="text-muted-foreground block text-sm">
                                Sample of {name.toLowerCase()}
                              </span>
                            </span>
                          </NavigationMenuLink>
                        </li>
                      ))}
                    </ul>
                  </NavigationMenuContent>
                </NavigationMenuItem>
              ))}
              <NavigationMenuItem>
                <NavigationMenuLink href="#menu" active className={navigationMenuTriggerStyle()}>
                  Current
                </NavigationMenuLink>
              </NavigationMenuItem>
            </NavigationMenuList>
          </PressMenu>
        </Section>

        <Section
          id="motion"
          title="Motion"
          intro="What moves once and then stands still. Under reduced motion nothing moves."
        >
          <div className="grid gap-10 md:grid-cols-2">
            <Sample title="The logo turns and grows when pointed at">
              <div className="w-fit">
                <Logo name="Sample name" />
              </div>
            </Sample>
            <Sample title="The parts of a hero arrive one after the other">
              <ArrivalSample />
            </Sample>
          </div>
          <Sample title="A list rises in turn the first time it is seen">
            <Reveal as="ul" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {['First', 'Second', 'Third', 'Fourth'].map((name) => (
                <li key={name} className="tint-panel rounded-md p-5 text-center font-medium">
                  {name} sample
                </li>
              ))}
            </Reveal>
          </Sample>
          <p className="text-muted-foreground max-w-prose">
            Cards, tiles and buttons grow and glow, and dialogs and sheets open with a spring: see their own
            sections. What moves without end has a page of its own.
          </p>
          <Link href="/design/sparkle" className={buttonVariants({ variant: 'outline', className: 'w-fit' })}>
            Endless movement
          </Link>
        </Section>

        <Section id="overlays" title="Dialogs, sheets and toasts" intro="Each has a close button.">
          <div className="flex flex-wrap gap-3">
            <Dialog>
              <DialogTrigger render={<Button />}>Open dialog</DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Sample dialog</DialogTitle>
                  <DialogDescription>It asks for one decision and says what will happen.</DialogDescription>
                </DialogHeader>
                <Field>
                  <FieldLabel htmlFor="dialog-text">Sample field</FieldLabel>
                  <Input id="dialog-text" />
                </Field>
                <DialogFooter>
                  <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
                  <DialogClose render={<Button />}>Confirm</DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            {(['right', 'left', 'bottom'] as const).map((side) => (
              <Sheet key={side}>
                <SheetTrigger render={<Button variant="outline" />}>Open {side} sheet</SheetTrigger>
                <SheetContent side={side}>
                  <SheetHeader>
                    <SheetTitle>Sample sheet</SheetTitle>
                    <SheetDescription>It slides in from the {side}.</SheetDescription>
                  </SheetHeader>
                  <SheetFooter>
                    <SheetClose render={<Button />}>Done</SheetClose>
                  </SheetFooter>
                </SheetContent>
              </Sheet>
            ))}
          </div>
          <ToastSamples />
        </Section>

        <Section
          id="notices"
          title="Notices"
          intro="Messages that stay on the page. Each says its kind in words."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <Notice kind="success" title="Sample saved">
              Say what happened, and what comes next.
            </Notice>
            <Notice kind="info" title="Sample message">
              Something worth knowing, with <a href="#notices">a link to more</a>.
            </Notice>
            <Notice kind="warning" title="Sample to look at">
              Something that needs a look before going on.
            </Notice>
            <Notice kind="error" title="Sample not saved">
              Say what went wrong, and how to put it right.
            </Notice>
          </div>
        </Section>

        <Section id="alerts" title="Alerts" intro="The plain box that notices are made of.">
          <div className="grid gap-4 md:grid-cols-2">
            <Alert>
              <InfoIcon aria-hidden="true" />
              <AlertTitle>Sample message</AlertTitle>
              <AlertDescription>Something worth knowing on this page.</AlertDescription>
            </Alert>
            <Alert variant="destructive">
              <CircleAlertIcon aria-hidden="true" />
              <AlertTitle>Sample problem</AlertTitle>
              <AlertDescription>What went wrong, and what to do next.</AlertDescription>
            </Alert>
          </div>
        </Section>

        <Section id="table" title="Table" intro="Rows light up when pointed at. A chosen row stays lit.">
          <Table>
            <TableCaption>Sample rows</TableCaption>
            <TableHeader>
              <TableRow>
                <TableHead className="w-12">
                  <span className="sr-only">Choose</span>
                </TableHead>
                <TableHead>Name</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ROWS.map((row, index) => (
                <TableRow key={row.name} data-state={index === 1 ? 'selected' : undefined}>
                  <TableCell>
                    <Checkbox aria-label={`Choose ${row.name.toLowerCase()}`} defaultChecked={index === 1} />
                  </TableCell>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{row.state}</Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{row.note}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Section>

        <Section
          id="responsive-table"
          title="Responsive table"
          intro="On a phone each row becomes a list. A table that is too wide scrolls inside its frame."
        >
          <ResponsiveTable caption="Sample responsive table" columns={COLUMNS} rows={EQUIPMENT_ROWS} />
          <ResponsiveTable caption="Sample wide table" columns={WIDE_COLUMNS} rows={WIDE_ROWS} />
        </Section>

        <Section id="waiting" title="Empty and loading" intro="What shows when there is nothing yet.">
          <div className="grid gap-6 md:grid-cols-2">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon aria-hidden="true" />
                </EmptyMedia>
                <EmptyTitle render={<h3 />}>No samples found</EmptyTitle>
                <EmptyDescription>Say why it is empty and what to do next.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline">Clear the sample filter</Button>
              </EmptyContent>
            </Empty>
            <Card>
              <CardHeader>
                <CardTitle render={<h3 />}>Loading</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4" aria-hidden="true">
                <Skeleton className="h-32 w-full" />
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-1/2" />
              </CardContent>
            </Card>
          </div>
        </Section>

        <Section id="frames" title="Frames" intro="What stands around a page. Each has a sample of its own.">
          <div className="flex flex-wrap gap-3">
            <Link href="/design/frame" className={buttonVariants({ variant: 'outline' })}>
              Public frame
            </Link>
            <Link href="/design/sign-in" className={buttonVariants({ variant: 'outline' })}>
              Sign-in frame
            </Link>
            <Link href="/design/admin" className={buttonVariants({ variant: 'outline' })}>
              Admin frame
            </Link>
          </div>
        </Section>

        <Section
          id="band"
          title="Contact band"
          intro="The end of a page. The second one is what shows while the contact details cannot be read."
        />
      </div>

      <ContactBand title="Sample contact band" settings={{ ok: true, settings: SAMPLE_SETTINGS }} />
      <ContactBand title="Sample band without details" settings={{ ok: false }} />
    </main>
  )
}
