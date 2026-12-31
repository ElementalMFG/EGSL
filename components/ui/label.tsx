'use client'

import * as React from 'react'
import { cn } from 'cn'

function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return (
    <label
      data-slot="label"
      className={cn(
        'group-data-[disabled=true]:text-muted-foreground peer-data-disabled:text-muted-foreground flex items-center gap-2 text-base leading-snug font-medium select-none peer-data-disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  )
}

export { Label }
