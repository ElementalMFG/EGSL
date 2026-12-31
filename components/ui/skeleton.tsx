import { cn } from 'cn'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      // Two pulses in 3 seconds, and then it stands still: movement for over 5 seconds would need a pause button.
      className={cn('bg-input/25 rounded-md motion-safe:animate-[pulse_1.5s_ease-in-out_2]', className)}
      {...props}
    />
  )
}

export { Skeleton }
