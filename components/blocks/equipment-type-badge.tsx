import { cn } from 'cn'
import {
  CableIcon,
  LampCeilingIcon,
  MonitorPlayIcon,
  PackageIcon,
  SparklesIcon,
  SpeakerIcon,
  TentIcon,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { EQUIPMENT_TYPES, type EquipmentType } from '@/lib/design/equipment-type'

const ICONS: Record<EquipmentType, LucideIcon> = {
  audio: SpeakerIcon,
  lighting: LampCeilingIcon,
  rigging: CableIcon,
  staging: TentIcon,
  video: MonitorPlayIcon,
  effects: SparklesIcon,
  other: PackageIcon,
}

/** The type of a piece of equipment: its name, with an icon and an accent colour beside it. */
export function EquipmentTypeBadge({ type, className }: { type: EquipmentType; className?: string }) {
  const { label, accent } = EQUIPMENT_TYPES[type]
  const Icon = ICONS[type]

  return (
    <Badge variant="outline" className={cn('bg-card border-current/40', accent, className)}>
      <Icon aria-hidden="true" />
      {label}
    </Badge>
  )
}
