'use client'

import { Radio as RadioPrimitive } from '@base-ui/react/radio'
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group'
import { cn } from 'cn'
import { labelledBy } from '@/components/ui/label'

function RadioGroup({ className, ...props }: RadioGroupPrimitive.Props) {
  return (
    <RadioGroupPrimitive data-slot="radio-group" className={cn('grid w-full gap-3', className)} {...props} />
  )
}

function RadioGroupItem({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      data-slot="radio-group-item"
      className={cn(
        'peer border-input bg-background not-data-disabled:hover:border-brand data-checked:border-brand data-checked:bg-primary data-checked:text-primary-foreground aria-invalid:border-destructive aria-invalid:inset-ring-destructive data-disabled:border-input data-disabled:bg-muted data-disabled:text-muted-foreground relative flex size-6 shrink-0 items-center justify-center rounded-full border aria-invalid:inset-ring data-disabled:cursor-not-allowed data-disabled:border-dashed',
        className,
      )}
      {...props}
      aria-labelledby={labelledBy(props)}
    >
      <RadioPrimitive.Indicator
        data-slot="radio-group-indicator"
        className="flex items-center justify-center"
      >
        <span className="size-2.5 rounded-full border-[5px] border-current" />
      </RadioPrimitive.Indicator>
    </RadioPrimitive.Root>
  )
}

export { RadioGroup, RadioGroupItem }
