import * as React from 'react'
import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        'border-input bg-background placeholder:text-muted-foreground not-disabled:hover:border-brand aria-invalid:border-destructive aria-invalid:inset-ring-destructive aria-invalid:hover:border-destructive disabled:border-input disabled:bg-muted disabled:text-muted-foreground file:text-brand h-11 w-full min-w-0 rounded-sm border px-3 text-base file:mr-3 file:h-full file:border-0 file:bg-transparent file:text-base file:font-medium disabled:cursor-not-allowed disabled:border-dashed aria-invalid:inset-ring md:h-10',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
