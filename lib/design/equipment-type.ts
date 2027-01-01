// Equipment types, their accent colours and tones: specs/002 data-model.md EquipmentType, FR-019.

import type { Tone } from '@/lib/design/tones'

export type EquipmentType = 'audio' | 'video' | 'lighting' | 'rigging' | 'staging' | 'effects' | 'other'

/** `accent` is a text colour class. Always show the label with it: colour is never the only signal. */
export const EQUIPMENT_TYPES: Record<EquipmentType, { label: string; accent: string; tone: Tone | null }> = {
  audio: { label: 'Audio', accent: 'text-type-audio', tone: 'audio' },
  video: { label: 'Video', accent: 'text-type-video', tone: 'audio' },
  lighting: { label: 'Lighting', accent: 'text-type-lighting', tone: 'lighting' },
  rigging: { label: 'Rigging', accent: 'text-type-rigging', tone: 'lighting' },
  staging: { label: 'Staging and structures', accent: 'text-type-staging', tone: 'neon' },
  effects: { label: 'Effects', accent: 'text-type-effects', tone: 'neon' },
  other: { label: 'Other', accent: 'text-muted-foreground', tone: null },
}
