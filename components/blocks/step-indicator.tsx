import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'

/**
 * Where the visitor is in a task of several steps; `current` counts from 1. On a phone only the current
 * step shows its name, and screen readers still get them all.
 */
export function StepIndicator({
  label,
  steps,
  current,
  className,
}: {
  label: string
  steps: readonly string[]
  current: number
  className?: string
}) {
  return (
    <ol aria-label={label} className={cn('flex max-sm:items-center', className)}>
      {steps.map((step, index) => {
        const number = index + 1
        const isDone = number < current
        const isCurrent = number === current
        return (
          <li
            key={step}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              'flex items-center sm:grid sm:grid-cols-[auto_1fr] sm:gap-y-3',
              // On a phone the current step first gets the room its name needs.
              number < steps.length && (isCurrent ? 'flex-auto sm:flex-1' : 'flex-1'),
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-full border-2 font-semibold tabular-nums',
                isDone && 'border-primary bg-primary text-primary-foreground',
                isCurrent && 'border-brand bg-glow shadow-brand-deep shadow-[0_0_1.5rem_0.25rem]',
                !isDone && !isCurrent && 'border-input bg-card text-muted-foreground',
              )}
            >
              {isDone ? <CheckIcon className="size-5" /> : number}
            </span>
            <span
              className={cn(
                'text-pretty sm:col-span-2 sm:row-start-2 sm:not-last:pr-4',
                isCurrent ? 'font-semibold max-sm:pl-3' : 'text-muted-foreground max-sm:sr-only',
              )}
            >
              {isDone && <span className="sr-only">Done: </span>}
              {step}
            </span>
            {number < steps.length && (
              <span
                aria-hidden="true"
                className={cn(
                  'mx-2 min-w-3 flex-1 border-t-2 sm:col-start-2 sm:row-start-1 sm:mx-3',
                  isDone && 'border-brand',
                )}
              />
            )}
          </li>
        )
      })}
    </ol>
  )
}
