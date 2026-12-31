'use client'

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'

const toggleVariants = cva(
  "group/toggle relative inline-flex items-center justify-center gap-2 rounded-lg border border-transparent text-base font-medium whitespace-nowrap not-data-disabled:hover:bg-muted aria-pressed:border-brand aria-pressed:bg-brand-deep aria-pressed:text-foreground aria-invalid:border-destructive aria-invalid:inset-ring aria-invalid:inset-ring-destructive data-disabled:cursor-not-allowed data-disabled:border-dashed data-disabled:border-input data-disabled:bg-muted data-disabled:text-muted-foreground after:inset-x-3 after:bottom-1 after:border-b-2 aria-pressed:after:opacity-100 after:pointer-events-none after:absolute after:border-brand after:opacity-0 after:transition-opacity after:duration-fast [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-transparent',
        outline: 'border-input bg-transparent not-data-disabled:hover:border-brand',
      },
      size: {
        default: 'h-11 min-w-11 px-4 md:h-10 md:min-w-10',
        sm: 'h-9 min-w-9 px-3 text-sm md:h-8 md:min-w-8',
        lg: 'h-12 min-w-12 px-5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Toggle, toggleVariants }
