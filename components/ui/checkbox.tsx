'use client'

import { Checkbox as CheckboxPrimitive } from '@base-ui/react/checkbox'
import { cn } from 'cn'
import { CheckIcon, MinusIcon } from 'lucide-react'
import { labelledBy } from '@/components/ui/label'

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer border-input bg-background not-data-disabled:hover:border-brand data-checked:border-brand data-checked:bg-primary data-checked:text-primary-foreground aria-invalid:border-destructive aria-invalid:inset-ring-destructive data-disabled:border-input data-disabled:bg-muted data-disabled:text-muted-foreground data-indeterminate:border-brand data-indeterminate:bg-primary data-indeterminate:text-primary-foreground relative flex size-6 shrink-0 items-center justify-center rounded-md border aria-invalid:inset-ring data-disabled:cursor-not-allowed data-disabled:border-dashed',
        className,
      )}
      {...props}
      aria-labelledby={labelledBy(props)}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="group/checkbox-indicator grid place-content-center text-current [&>svg]:size-4"
      >
        <CheckIcon aria-hidden="true" className="group-data-indeterminate/checkbox-indicator:hidden" />
        <MinusIcon aria-hidden="true" className="hidden group-data-indeterminate/checkbox-indicator:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
