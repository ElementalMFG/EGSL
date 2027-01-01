'use client'

import { useId } from 'react'
import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'
import { FieldError } from '@/components/ui/field'

/**
 * A box to tick that also works without scripts, unlike the one in components/ui, which only a script can tick. It
 * looks the same.
 */
export function CheckField({
  label,
  name,
  checked,
  fault,
  className,
}: {
  label: string
  name: string
  checked?: boolean
  fault?: string
  className?: string
}) {
  const id = useId()
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 font-medium">
        <span className="relative flex size-6 shrink-0">
          <input
            type="checkbox"
            name={name}
            defaultChecked={checked}
            aria-invalid={fault ? true : undefined}
            aria-describedby={fault && id}
            className="peer border-input bg-background hover:border-brand checked:border-brand checked:bg-primary aria-invalid:border-destructive aria-invalid:inset-ring-destructive size-6 cursor-pointer appearance-none rounded-sm border aria-invalid:inset-ring forced-colors:appearance-auto"
          />
          <CheckIcon
            aria-hidden="true"
            className="text-primary-foreground pointer-events-none absolute inset-1 hidden size-4 peer-checked:block forced-colors:hidden"
          />
        </span>
        {label}
      </label>
      {fault && <FieldError id={id}>{fault}</FieldError>}
    </div>
  )
}
