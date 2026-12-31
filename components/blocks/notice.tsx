import type { ReactNode } from 'react'
import { cn } from 'cn'
import { CircleCheckIcon, CircleXIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

// A warning or an error interrupts a screen reader; the other two wait until it has finished.
const KINDS = {
  success: { word: 'Success', role: 'status', Icon: CircleCheckIcon, edge: '[--edge:var(--success)]' },
  info: { word: 'Information', role: 'status', Icon: InfoIcon, edge: '[--edge:var(--info)]' },
  warning: { word: 'Warning', role: 'alert', Icon: TriangleAlertIcon, edge: '[--edge:var(--warning)]' },
  error: { word: 'Error', role: 'alert', Icon: CircleXIcon, edge: '[--edge:var(--destructive)]' },
} as const

/** A message that stays on the page. Its kind is said in words, never by colour alone (FR-019). */
export function Notice({
  kind,
  title,
  children,
  className,
}: {
  kind: keyof typeof KINDS
  title: string
  children?: ReactNode
  className?: string
}) {
  const { word, role, Icon, edge } = KINDS[kind]

  return (
    <Alert role={role} className={cn('tint-panel gap-x-4! border-2 p-5', edge, className)}>
      <Icon aria-hidden="true" className="size-7 text-(--edge)!" />
      <AlertTitle className="text-lg font-bold">
        <span className="text-(--edge)">{word}:</span> {title}
      </AlertTitle>
      {children && <AlertDescription>{children}</AlertDescription>}
    </Alert>
  )
}
