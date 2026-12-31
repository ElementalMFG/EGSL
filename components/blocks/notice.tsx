import type { ReactNode } from 'react'
import { cn } from 'cn'
import { CircleCheckIcon, CircleXIcon, InfoIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'

// A warning or an error interrupts a screen reader; the other two wait until it has finished.
const KINDS = {
  success: { word: 'Success', role: 'status', Icon: CircleCheckIcon, tone: '[--tone:var(--success)]' },
  info: { word: 'Information', role: 'status', Icon: InfoIcon, tone: '[--tone:var(--info)]' },
  warning: { word: 'Warning', role: 'alert', Icon: TriangleAlertIcon, tone: '[--tone:var(--warning)]' },
  error: { word: 'Error', role: 'alert', Icon: CircleXIcon, tone: '[--tone:var(--destructive)]' },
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
  const { word, role, Icon, tone } = KINDS[kind]

  return (
    <Alert role={role} className={cn('notice-tone px-5 py-4', tone, className)}>
      <Icon aria-hidden="true" className="text-(--tone)!" />
      <AlertTitle>
        <span className="text-(--tone)">{word}:</span> {title}
      </AlertTitle>
      {children && <AlertDescription>{children}</AlertDescription>}
    </Alert>
  )
}
