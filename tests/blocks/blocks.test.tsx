// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ContactBand } from '@/components/blocks/contact-band'
import { EquipmentTypeBadge } from '@/components/blocks/equipment-type-badge'
import { FilterPanel } from '@/components/blocks/filter-panel'
import { ImageWithFallback } from '@/components/blocks/image-with-fallback'
import { Notice } from '@/components/blocks/notice'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { SectionHeading } from '@/components/blocks/section-heading'
import { StatTile } from '@/components/blocks/stat-tile'
import { StepIndicator } from '@/components/blocks/step-indicator'
import { AuthFrame } from '@/components/shell/auth-frame'
import { EQUIPMENT_TYPES, type EquipmentType } from '@/lib/design/equipment-type'
import type { PublicSettings, PublicSettingsResult } from '@/lib/settings/public-settings'

// What the building blocks say and how they are named (T022; FR-009, FR-019, FR-020). There are no
// styles here: how they look, and the table on a small screen, are in e2e/look.spec.ts.

afterEach(cleanup)

/** Icons beside words say nothing of their own. */
function expectIconsHidden(area: HTMLElement) {
  for (const icon of area.querySelectorAll('svg')) {
    expect(icon.closest('[aria-hidden="true"]'), icon.outerHTML).not.toBeNull()
  }
}

describe('SectionHeading', () => {
  it('is a second-level heading unless told otherwise', () => {
    render(<SectionHeading title="Sample heading" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Sample heading' })).toBeInTheDocument()
  })

  it('takes the third level inside a section', () => {
    render(<SectionHeading title="Sample heading" level={3} />)
    expect(screen.getAllByRole('heading')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 3, name: 'Sample heading' })).toBeInTheDocument()
  })

  it('keeps the description out of the heading, and can name the section it heads', () => {
    render(
      <section aria-labelledby="sample">
        <SectionHeading id="sample" title="Sample heading" description="Sample description" />
      </section>,
    )
    const section = screen.getByRole('region', { name: 'Sample heading' })
    expect(within(section).getByText('Sample description')).toBeInTheDocument()
    expect(within(section).getByRole('heading')).toHaveAccessibleName('Sample heading')
  })
})

describe('Notice', () => {
  it.each([
    ['success', 'status', /success/i],
    ['info', 'status', /information/i],
    ['warning', 'alert', /warning/i],
    ['error', 'alert', /error/i],
  ] as const)('%s is announced as %s and says its kind in words', (kind, role, word) => {
    render(
      <Notice kind={kind} title="Sample title">
        Sample details
      </Notice>,
    )
    const announced = [...screen.queryAllByRole('status'), ...screen.queryAllByRole('alert')]
    expect(announced).toEqual([screen.getByRole(role)])
    expect(announced[0]).toHaveTextContent('Sample title')
    expect(announced[0]).toHaveTextContent('Sample details')
    expect(announced[0]).toHaveTextContent(word)
    expectIconsHidden(announced[0]!)
  })
})

describe('EquipmentTypeBadge', () => {
  const TYPES: [EquipmentType, RegExp][] = [
    ['audio', /audio/i],
    ['lighting', /lighting/i],
    ['staging', /staging/i],
    ['video', /video/i],
    ['effects', /effects/i],
    ['rigging', /rigging/i],
    ['other', /other/i],
  ]

  it('has a label of its own for each of the seven types', () => {
    expect(Object.keys(EQUIPMENT_TYPES).toSorted()).toEqual(TYPES.map(([type]) => type).toSorted())
    expect(new Set(Object.values(EQUIPMENT_TYPES).map(({ label }) => label)).size).toBe(TYPES.length)
  })

  it.each(TYPES)('says "%s" in words', (type, word) => {
    const { container } = render(<EquipmentTypeBadge type={type} />)
    expect(EQUIPMENT_TYPES[type].label).toMatch(word)
    expect(screen.getByText(EQUIPMENT_TYPES[type].label)).toBeInTheDocument()
    expectIconsHidden(container)
  })

  it.each([
    ['audio', 'audio'],
    ['video', 'audio'],
    ['lighting', 'lighting'],
    ['rigging', 'lighting'],
    ['staging', 'neon'],
    ['effects', 'neon'],
    ['other', null],
  ] as const)('gives %s the tone %s', (type, tone) => {
    expect(EQUIPMENT_TYPES[type].tone).toBe(tone)
  })

  it('gives every type its own accent, and none to "other"', () => {
    for (const [type] of TYPES) {
      const named = EQUIPMENT_TYPES[type].accent.match(/type-[a-z]+/g) ?? []
      expect([...new Set(named)], type).toEqual(type === 'other' ? [] : [`type-${type}`])
    }
  })
})

describe('ImageWithFallback', () => {
  const show = (src: string, alt = 'Sample photo') => (
    <ImageWithFallback src={src} alt={alt} width={400} height={300} />
  )
  const pictures = (container: HTMLElement) =>
    [...container.querySelectorAll('img')].map((image) => decodeURIComponent(image.src))

  it('shows the image, named by its alternative text', () => {
    const { container } = render(show('/sample.png'))
    expect(screen.getByRole('img', { name: 'Sample photo' })).toBeInTheDocument()
    expect(pictures(container)).toEqual([expect.stringContaining('/sample.png')])
  })

  it('puts a stand-in with the same name in place of an image that fails', () => {
    const { container } = render(show('/missing.png'))
    fireEvent.error(screen.getByRole('img', { name: 'Sample photo' }))
    expect(screen.getAllByRole('img', { name: 'Sample photo' })).toHaveLength(1)
    expect(pictures(container)).not.toContainEqual(expect.stringContaining('/missing.png'))
  })

  it('keeps the stand-in of a decorative image from screen readers', () => {
    const { container } = render(show('/missing.png', ''))
    fireEvent.error(container.querySelector('img')!)
    expect(pictures(container)).not.toContainEqual(expect.stringContaining('/missing.png'))
    expect(container).not.toBeEmptyDOMElement()
    expect(screen.queryByRole('img')).toBeNull()
    expectIconsHidden(container)
  })

  it('tries again when it is given another image', () => {
    const { container, rerender } = render(show('/missing.png'))
    fireEvent.error(screen.getByRole('img', { name: 'Sample photo' }))
    rerender(show('/sample.png'))
    expect(pictures(container)).toEqual([expect.stringContaining('/sample.png')])
  })
})

describe('StatTile', () => {
  it('ties the number to what it counts', () => {
    render(<StatTile label="Sample count" value="12" hint="Sample hint" />)
    const tile = screen.getByRole('group', { name: 'Sample count' })
    expect(within(tile).getByText('12')).toBeInTheDocument()
    expect(within(tile).getByText('Sample hint')).toBeInTheDocument()
    expectIconsHidden(tile)
  })

  // Which colour each one is, and that it can be read, is measured in e2e/components.spec.ts.
  it('looks different in each of its four accents, and is green unless told otherwise', () => {
    const draw = (props: { accent?: string }) => {
      const { container, unmount } = render(
        <StatTile label="Sample count" value="12" {...(props as object)} />,
      )
      const drawn = container.innerHTML.replace(/ (id|aria-labelledby)="[^"]*"/g, '')
      unmount()
      return drawn
    }
    const tiles = ['green', 'cyan', 'purple', 'orange'].map((accent) => draw({ accent }))
    expect(new Set(tiles).size).toBe(4)
    expect(draw({})).toBe(tiles[0])
  })
})

describe('StepIndicator', () => {
  const STEPS = ['First', 'Second', 'Third', 'Fourth']
  const steps = () => within(screen.getByRole('list', { name: 'Sample steps' })).getAllByRole('listitem')

  it('lists every step in order', () => {
    render(<StepIndicator label="Sample steps" steps={STEPS} current={3} />)
    expect(steps()).toHaveLength(STEPS.length)
    for (const [i, step] of steps().entries()) expect(step).toHaveTextContent(STEPS[i]!)
    expectIconsHidden(screen.getByRole('list'))
  })

  it('gives each step a colour of its own while it is the current one', () => {
    const looks = STEPS.map((_, i) => {
      render(<StepIndicator label="Sample steps" steps={STEPS} current={i + 1} />)
      const circle = within(steps()[i]!).getByText(String(i + 1))
      const look = circle.className
      cleanup()
      return look
    })
    expect(new Set(looks).size).toBe(STEPS.length)
  })

  it.each([1, 3, 4])('marks step %i as the current one, and those before it as done', (current) => {
    render(<StepIndicator label="Sample steps" steps={STEPS} current={current} />)
    const marked = steps().map((step) => {
      const marks = [step, ...step.querySelectorAll('[aria-current]')]
      return marks.some((mark) => mark.getAttribute('aria-current') === 'step')
    })
    expect(marked).toEqual(STEPS.map((_, i) => i === current - 1))
    // In words, because a tick or a colour alone is not announced.
    expect(steps().map((step) => /done/i.test(step.textContent))).toEqual(
      STEPS.map((_, i) => i < current - 1),
    )
  })
})

describe('FilterPanel', () => {
  const panel = () => screen.getByRole('region', { name: 'Sample filters' })
  const show = (count: number) =>
    render(
      <FilterPanel title="Sample filters" count={count} clearHref="/sample">
        <label>
          <input type="checkbox" /> Sample choice
        </label>
      </FilterPanel>,
    )

  it('is a named region around its controls', () => {
    show(0)
    expect(within(panel()).getByRole('checkbox', { name: 'Sample choice' })).toBeInTheDocument()
    expectIconsHidden(panel())
  })

  it('says how many filters are on, and offers to clear them', () => {
    show(2)
    expect(within(panel()).getByText(/\b2\b/)).toBeInTheDocument()
    expect(within(panel()).getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/sample')
  })

  it('has nothing to clear when no filter is on', () => {
    show(0)
    expect(within(panel()).queryByRole('link', { name: 'Clear filters' })).toBeNull()
  })
})

describe('ResponsiveTable', () => {
  const COLUMNS = [
    { key: 'item', label: 'Item' },
    { key: 'state', label: 'State' },
  ]
  const ROWS = [
    { id: 'one', item: 'Sample one', state: <strong>Ready</strong> },
    { id: 'two', item: 'Sample two', state: 'Waiting' },
  ]
  const table = () => screen.getByRole('table', { name: 'Sample table' })
  const show = () => render(<ResponsiveTable caption="Sample table" columns={COLUMNS} rows={ROWS} />)

  it('is a table named by its caption, with a header for each column', () => {
    show()
    const headers = within(table()).getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent)).toEqual(['Item', 'State'])
  })

  it('has a row for each entry, with the values in column order', () => {
    show()
    const rows = within(table()).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(ROWS.length)
    for (const [i, values] of [
      ['Sample one', 'Ready'],
      ['Sample two', 'Waiting'],
    ].entries()) {
      const cells = [...rows[i]!.children]
      expect(cells).toHaveLength(COLUMNS.length)
      for (const [j, value] of values.entries()) expect(cells[j]).toHaveTextContent(value)
    }
  })
})

describe('ContactBand', () => {
  const settings: PublicSettings = {
    name: 'Sample name',
    tagline: 'Sample tagline',
    phone: '+1 (555) 010-0100',
    email: null,
    facebook: null,
    instagram: null,
  }
  const show = (result: PublicSettingsResult) => {
    render(<ContactBand title="Sample band" settings={result} />)
    return within(screen.getByRole('region', { name: 'Sample band' }))
  }
  const calls = () => document.querySelectorAll('a[href^="tel:"]')

  it('has a second-level heading', () => {
    const band = show({ ok: true, settings })
    expect(band.getByRole('heading', { level: 2, name: 'Sample band' })).toBeInTheDocument()
  })

  it.each<[string, PublicSettingsResult]>([
    ['everything is set', { ok: true, settings }],
    ['the phone number is missing', { ok: true, settings: { ...settings, phone: null } }],
    ['the settings cannot be read', { ok: false }],
  ])('links to the contact page when %s', (_case, result) => {
    expect(show(result).getByRole('link', { name: 'Contact us' })).toHaveAttribute('href', '/contact')
  })

  it('shows the phone number as a call link', () => {
    const band = show({ ok: true, settings })
    const call = band.getByRole('link', { name: (name) => name.includes('+1 (555) 010-0100') })
    expect(call).toHaveAttribute('href', 'tel:+15550100100')
  })

  it('shows a plain TODO(owner) for a missing phone number', () => {
    const band = show({ ok: true, settings: { ...settings, phone: null } })
    expect(band.getByText('TODO(owner): phone number').closest('a, button')).toBeNull()
    expect(calls()).toHaveLength(0)
  })

  it('leaves the phone number out when the settings cannot be read', () => {
    show({ ok: false })
    expect(document.body).not.toHaveTextContent('TODO(owner)')
    expect(calls()).toHaveLength(0)
  })
})

describe('AuthFrame', () => {
  it('has the main heading of the page, its description and the form', () => {
    render(
      <AuthFrame title="Sample sign-in" description="Sample description">
        <button type="button">Sample button</button>
      </AuthFrame>,
    )
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'Sample sign-in' })).toBeInTheDocument()
    expect(screen.getByText('Sample description')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sample button' })).toBeInTheDocument()
    // The public frame around it has the page's only <main>.
    expect(screen.queryByRole('main')).toBeNull()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  })
})
