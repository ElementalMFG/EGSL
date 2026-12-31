import { cn } from 'cn'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div data-slot="skeleton" className={cn('bg-input/25 animate-pulse rounded-md', className)} {...props} />
  )
}

export { Skeleton }
