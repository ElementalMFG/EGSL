import { cn } from 'cn'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { ACCENTS } from '@/lib/design/tones'

/** Each step has a colour of its own while it is the current one. What is done is green, with a tick. */
const COLOURS = [ACCENTS.green, ACCENTS.purple, ACCENTS.orange, ACCENTS.cyan]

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
          const { text, edge } = isCurrent ? COLOURS[index % COLOURS.length]! : ACCENTS.green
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
                    isDone || isCurrent
                      ? ['border-(--edge) bg-(--edge)/20', edge, text]
                      : 'border-input bg-card text-muted-foreground',
                    isCurrent && 'shadow-[0_0_20px_var(--edge)]',
                  )}
                >
                  {isDone ? <CheckIcon className="size-5" /> : number}
                </span>
                {number < steps.length && (
                  // A line with an arrowhead, which needs more room than a phone has.
                  <span
                    className={cn(
                      'flex flex-1 items-center sm:mr-1 sm:ml-3',
                      isDone ? 'text-brand' : 'text-input',
                    )}
                  >
                    <span className="flex-1 border-t-2 border-current" />
                    <ChevronRightIcon className="-ml-3 size-5 shrink-0 max-sm:hidden" />
                  </span>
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
