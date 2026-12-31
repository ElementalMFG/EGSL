import { cn } from 'cn'
import { CheckIcon } from 'lucide-react'

/**
 * Where the visitor is in a task of several steps; `current` counts from 1. On a phone the names do not
 * fit side by side: only the current one shows, on a line below. Screen readers always get them all.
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
    <div className={cn('flex flex-col gap-3', className)}>
      <ol aria-label={label} className="flex">
        {steps.map((step, index) => {
          const number = index + 1
          const isDone = number < current
          const isCurrent = number === current
          return (
            <li
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              // On a tablet a step with a long word gets more room, so that the word stays whole.
              className="relative min-w-0 not-last:flex-1 sm:not-last:flex-[1_1_min-content] sm:last:max-w-40 lg:not-last:flex-1"
            >
              <div aria-hidden="true" className="flex items-center">
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-semibold tabular-nums sm:size-10',
                    isDone && 'border-primary bg-primary text-primary-foreground',
                    isCurrent && 'border-brand bg-glow shadow-brand-deep shadow-[0_0_1.5rem_0.25rem]',
                    !isDone && !isCurrent && 'border-input bg-card text-muted-foreground',
                  )}
                >
                  {isDone ? <CheckIcon className="size-5" /> : number}
                </span>
                {number < steps.length && (
                  <span className={cn('flex-1 border-t-2 sm:mx-3', isDone && 'border-brand')} />
                )}
              </div>
              <div
                className={cn(
                  'wrap-break-word hyphens-auto max-sm:sr-only sm:mt-3',
                  number < steps.length && 'sm:pr-4',
                  isCurrent ? 'font-semibold' : 'text-muted-foreground',
                )}
              >
                {isDone && <span className="sr-only">Done: </span>}
                {step}
              </div>
            </li>
          )
        })}
      </ol>
      {/* The list has already said this to screen readers. */}
      <p aria-hidden="true" className="font-semibold wrap-anywhere sm:hidden">
        {`Step ${current} of ${steps.length}: ${steps[current - 1] ?? ''}`}
      </p>
    </div>
  )
}
