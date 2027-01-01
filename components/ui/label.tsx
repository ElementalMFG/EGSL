'use client'

import * as React from 'react'
import { cn } from 'cn'

/** The id a `Label` gives itself, so that the control with this id can name it. */
const labelIdOf = (controlId: string) => `${controlId}-label`

/**
 * What names a checkbox or radio button. It is a `<span>`, which no label reaches by itself: Base UI
 * looks its label up only once the scripts run, and until then it would have no name. So a control with
 * an `id` needs a `Label` with that `htmlFor`, unless it is named by an `aria-` attribute.
 */
function labelledBy(control: { id?: string; 'aria-label'?: string; 'aria-labelledby'?: string }) {
  if (control['aria-labelledby'] || control['aria-label'] || !control.id) return control['aria-labelledby']
  return labelIdOf(control.id)
}

/** It takes no `id` of its own: the control it names looks for the one made here. */
function Label({ className, htmlFor, ...props }: Omit<React.ComponentProps<'label'>, 'id'>) {
  return (
    <label
      data-slot="label"
      htmlFor={htmlFor}
      id={htmlFor && labelIdOf(htmlFor)}
      className={cn(
        'group-data-[disabled=true]:text-muted-foreground peer-data-disabled:text-muted-foreground flex items-center gap-2 text-base leading-snug font-medium select-none peer-data-disabled:cursor-not-allowed',
        className,
      )}
      {...props}
    />
  )
}

export { Label, labelledBy }
