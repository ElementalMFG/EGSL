// Equipment types and their accent colours: specs/002 data-model.md EquipmentType, FR-019.

export type EquipmentType = 'audio' | 'lighting' | 'staging' | 'video' | 'effects' | 'other'

/** `accent` is a text colour class. Always show the label with it: colour is never the only signal. */
export const EQUIPMENT_TYPES: Record<EquipmentType, { label: string; accent: string }> = {
  audio: { label: 'Audio', accent: 'text-type-audio' },
  lighting: { label: 'Lighting', accent: 'text-type-lighting' },
  staging: { label: 'Staging and structures', accent: 'text-type-staging' },
  video: { label: 'Video', accent: 'text-type-video' },
  effects: { label: 'Effects', accent: 'text-type-effects' },
  other: { label: 'Other', accent: 'text-muted-foreground' },
}
