import * as React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from 'cn'

/**
 * Add `card-glow` when the card leads somewhere, so it grows and glows on hover and keyboard focus; it
 * brings its own edge. The card must not clip its overflow: that would cut the glow off.
 */
function Card({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        'group/card bg-card text-card-foreground shadow-card flex flex-col gap-(--card-spacing) rounded-md py-(--card-spacing) text-base [--card-spacing:--spacing(6)] not-[.card-glow]:border has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-[inherit] *:[img:last-child]:rounded-b-[inherit]',
        className,
      )}
      {...props}
    />
  )
}

/**
 * A `CardAction` stands beside the title, or on a line below where the title would get too narrow: its longest
 * word sets its least width, and only a word wider than the card breaks. The size containment keeps such a
 * word from widening what is around the card. It also means that such a header gives the card no width: a card
 * that is as wide as its contents (`w-fit`) then needs a width of its own.
 */
function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'flex flex-col gap-2 rounded-t-[inherit] px-(--card-spacing) has-data-[slot=card-action]:flex-row has-data-[slot=card-action]:flex-wrap has-data-[slot=card-action]:items-start has-data-[slot=card-action]:contain-inline-size has-data-[slot=card-action]:*:data-[slot=card-title]:max-w-full has-data-[slot=card-action]:*:data-[slot=card-title]:flex-[1_1_8rem] has-data-[slot=card-action]:*:data-[slot=card-title]:wrap-break-word [.border-b]:pb-(--card-spacing)',
        className,
      )}
      {...props}
    />
  )
}

/** Pass `render={<h3 />}` where the title is a heading of the page. */
function CardTitle({ className, render, ...props }: useRender.ComponentProps<'div'>) {
  return useRender({
    defaultTagName: 'div',
    props: mergeProps<'div'>(
      {
        className: cn(
          'font-heading text-2xl font-bold group-data-[size=sm]/card:text-lg group-data-[size=sm]/card:leading-snug',
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: 'card-title' },
  })
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-description"
      className={cn('text-muted-foreground order-last w-full text-base', className)}
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="card-action" className={cn('flex max-w-full flex-wrap gap-2', className)} {...props} />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-(--card-spacing)', className)} {...props} />
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'bg-background/40 flex items-center gap-3 rounded-b-[inherit] border-t p-(--card-spacing)',
        className,
      )}
      {...props}
    />
  )
}

export { Card, CardHeader, CardFooter, CardTitle, CardAction, CardDescription, CardContent }
