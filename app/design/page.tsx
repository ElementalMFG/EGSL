import type { ReactNode } from 'react'
import {
  ArrowRightIcon,
  AudioLinesIcon,
  CircleAlertIcon,
  InfoIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  NavigationMenu,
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
import { assertReferencePage } from '@/lib/design/reference-page'
import { ChoiceSamples, FieldSamples } from './form-samples'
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
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-8 border-t py-14">
      <div className="flex flex-col gap-2">
        <h2 id={id}>{title}</h2>
        <p className="text-muted-foreground max-w-prose">{intro}</p>
      </div>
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

export default function DesignPage() {
  assertReferencePage()

  return (
    <main>
      <div className="section-glow">
        <header className="mx-auto flex max-w-6xl flex-col items-start gap-6 px-4 py-20 md:px-8 md:py-32">
          <Badge variant="outline">Sample content only</Badge>
          <h1 className="heading-gradient">Reference</h1>
          <p className="text-muted-foreground max-w-prose">
            Every building block of the site, in each of its states. Point at them, press them and move
            through them with the Tab key.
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
      </div>

      <div className="mx-auto max-w-6xl px-4 pb-20 md:px-8">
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
          </div>
        </Section>

        <Section
          id="cards"
          title="Cards"
          intro="Cards that lead somewhere light up when pointed at or focused."
        >
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { title: 'Lights up', Icon: LightbulbIcon },
              { title: 'Lights up too', Icon: AudioLinesIcon },
            ].map(({ title, Icon }) => (
              <Card key={title} className="card-glow">
                <CardHeader>
                  <Icon aria-hidden="true" className="text-brand mb-2 size-7" />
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
        </Section>

        <Section id="fields" title="Form fields" intro="Every field has a label. Errors say how to fix them.">
          <FieldSamples />
          <ChoiceSamples />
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
          <NavigationMenu aria-label="Sample menu">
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
          </NavigationMenu>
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

        <Section id="alerts" title="Alerts" intro="Messages that stay on the page.">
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
      </div>
    </main>
  )
}
