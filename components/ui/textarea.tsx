import * as React from 'react'
import { cn } from 'cn'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-input bg-background placeholder:text-muted-foreground not-disabled:hover:border-brand aria-invalid:border-destructive aria-invalid:inset-ring-destructive aria-invalid:hover:border-destructive disabled:border-input disabled:bg-muted disabled:text-muted-foreground flex field-sizing-content min-h-28 w-full min-w-0 rounded-lg border px-3 py-2 text-base disabled:cursor-not-allowed disabled:border-dashed aria-invalid:inset-ring',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
