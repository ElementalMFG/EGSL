import type { EquipmentType } from '@/lib/design/equipment-type'

// The content of the home page: specs/002 data-model.md HomeContent. Only services and wording from
// docs/rebuild/business-facts.md. Numbers and further claims come from the owner (O12).

interface HomeContent {
  /** Four services, named briefly under the title. */
  facts: readonly string[]
  /** The number tiles. `null` shows a visible `TODO(owner)`. */
  stats: readonly { label: string; value: string | number | null }[]
  /** Without `href` a tile is no link; 004 adds the addresses with the catalog. */
  tiles: readonly { type: EquipmentType; href?: string }[]
  /** Without `href` a card is no link; 003 adds the addresses with the pages. */
  services: readonly { title: string; text?: string; href?: string }[]
}

export const homeContent: HomeContent = {
  facts: ['Sound & Lighting', 'Stage Design', 'Dome Rentals', 'Events Production'],
  stats: [
    { label: 'Events produced', value: null },
    { label: 'Clients served', value: null },
    { label: 'Years in business', value: null },
    { label: 'Pieces of equipment', value: null },
  ],
  tiles: [
    { type: 'audio' },
    { type: 'lighting' },
    { type: 'staging' },
    { type: 'video' },
    { type: 'effects' },
    { type: 'rigging' },
  ],
  services: [
    { title: 'Equipment Rentals', text: 'Handling all equipment big and small' },
    {
      title: 'Art Installations',
      text: 'Transform your event experiences and locations into awe-inspiring works of art',
    },
    {
      title: 'Event Production',
      text: 'Front-of-house, stage and backstage support, unique event design and production ideas',
    },
  ],
}
