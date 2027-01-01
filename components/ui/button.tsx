import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from 'cn'

// Border colour, text and icon sizes sit in the variants, not in the shared classes: a link styled with
// buttonVariants() does not pass through cn(), so two values for one property would clash.
const buttonVariants = cva(
  'group/button relative isolate inline-flex shrink-0 items-center justify-center gap-2 rounded-sm border-2 font-medium whitespace-nowrap select-none motion-safe:not-aria-[haspopup]:active:translate-y-px data-disabled:pointer-events-none data-disabled:border-dashed data-disabled:border-input data-disabled:bg-muted data-disabled:bg-none data-disabled:text-muted-foreground data-disabled:no-underline aria-invalid:border-destructive aria-invalid:inset-ring aria-invalid:inset-ring-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // before:-inset-px pulls the glow out over the border, as far as it can without counting as overflow.
        default:
          'gradient-neon tile-glow border-transparent bg-origin-border text-primary-foreground before:-inset-px',
        outline:
          'tile-glow border-brand text-brand before:-inset-px hover:bg-primary hover:text-primary-foreground',
        ghost: 'border-transparent text-brand hover:bg-muted hover:text-foreground aria-expanded:bg-muted',
        link: 'border-transparent text-brand underline underline-offset-4 hover:text-foreground',
        destructive: 'border-destructive bg-card text-destructive hover:bg-destructive hover:text-background',
      },
      // 44px high on phones and 40px from 768px up; never below 24px.
      size: {
        default: "h-11 px-4 text-base md:h-10 [&_svg:not([class*='size-'])]:size-4",
        sm: "h-9 px-3 text-sm md:h-8 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-12 px-6 text-base [&_svg:not([class*='size-'])]:size-5",
        icon: "size-11 md:size-10 [&_svg:not([class*='size-'])]:size-5",
        'icon-sm': "size-9 md:size-8 [&_svg:not([class*='size-'])]:size-4",
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
