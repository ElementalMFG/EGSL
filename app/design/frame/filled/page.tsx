import type { Metadata } from 'next'
import { cn } from 'cn'
import { ShoppingCartIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { SiteFrame } from '@/components/shell/site-frame'
import { assertReferencePage } from '@/lib/design/reference-page'
import { sampleNav } from '@/lib/navigation/site-nav'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Filled public frame' }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

/** With wider text spacing the row is too full for one line; then the words go onto two, as in the header itself. */
const WRAPS = 'h-auto min-h-10 shrink py-1 text-sm leading-tight whitespace-normal md:h-auto'

/** The fullest header there will be: buttons stand in for what 006 and 011 bring. Only the basket opens something. */
export default async function FilledFramePage() {
  assertReferencePage()

  return (
    <SiteFrame
      nav={sampleNav}
      settings={await readPublicSettings()}
      accountSlot={
        <>
          <Button variant="ghost" className={cn(WRAPS, 'text-foreground xl:px-2')}>
            Sign In
          </Button>
          <Button variant="outline" className={cn(WRAPS, 'font-bold xl:px-2.5')}>
            Get Started
          </Button>
        </>
      }
      basketSlot={
        <Sheet>
          <SheetTrigger render={<Button variant="ghost" size="icon" className="text-foreground" />}>
            <ShoppingCartIcon aria-hidden="true" />
            <span className="sr-only">Sample basket</span>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Sample basket</SheetTitle>
              <SheetDescription>It holds nothing yet.</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      }
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col items-start gap-6 px-4 py-20 md:px-8 md:py-28">
        <Badge variant="outline">Sample contents only</Badge>
        <h1 className="heading-gradient">Filled public frame</h1>
        <p className="text-muted-foreground max-w-prose text-lg">
          The header with a sample basket and a sample account in their places. The basket opens an empty
          drawer; the other buttons do nothing yet.
        </p>
      </div>
    </SiteFrame>
  )
}
