import type { ReactNode } from 'react'
import { cn } from 'cn'
import { TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Column = { key: string; label: string }
type Row = { id: string; [key: string]: ReactNode }

/**
 * A table that becomes a list of labelled values below 640 pixels. Above that, a table wider than its
 * place scrolls inside its own frame, which the keyboard can reach. The first column names the row.
 *
 * The roles are written out because browsers drop those of a table that is not laid out as one. With them
 * the column headers still name each cell, so the label in front of a value is for the eye only.
 */
export function ResponsiveTable({
  caption,
  columns,
  rows,
  compact,
  className,
}: {
  caption: string
  columns: readonly Column[]
  rows: readonly Row[]
  /** For many short rows: below 640 pixels the first two values share a line, and the others follow, unlabelled. */
  compact?: boolean
  className?: string
}) {
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className={cn(
        'bg-card border-neon-green/30 shadow-card overflow-x-auto rounded-md border-2',
        className,
      )}
    >
      <table role="table" data-slot="table" className="w-full max-sm:block">
        {/* Sticky, so it stays in place while the columns below it move. */}
        <caption className="px-4 py-3 text-left text-lg font-bold max-sm:block">
          <span className="sticky left-4">{caption}</span>
        </caption>
        <TableHeader role="rowgroup" className="border-neon-green/20 border-t max-sm:sr-only">
          <TableRow role="row" className="border-neon-green/20 hover:bg-transparent">
            {columns.map(({ key, label }) => (
              <TableHead key={key} role="columnheader" scope="col" className="px-4 whitespace-nowrap">
                {label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup" className="border-neon-green/20 max-sm:block max-sm:border-t">
          {rows.map((row) => (
            <TableRow
              key={row.id}
              role="row"
              className={
                compact
                  ? 'max-sm:flex max-sm:flex-wrap max-sm:gap-x-3 max-sm:px-4 max-sm:py-3'
                  : 'max-sm:block max-sm:py-3'
              }
            >
              {columns.map(({ key, label }, index) => {
                const Cell = index === 0 ? 'th' : 'td'
                return (
                  <Cell
                    key={key}
                    data-slot="table-cell"
                    data-label={label}
                    {...(index === 0 ? { role: 'rowheader', scope: 'row' } : { role: 'cell' })}
                    className={cn(
                      'px-4 py-3 text-left align-middle font-normal first:font-medium',
                      compact
                        ? 'max-sm:text-muted-foreground max-sm:first:text-foreground max-sm:p-0 max-sm:text-sm max-sm:first:w-[calc(100%-7rem)] max-sm:first:text-base max-sm:nth-2:w-25 max-sm:nth-2:text-right'
                        : 'max-sm:column-name max-sm:grid max-sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] max-sm:items-baseline max-sm:gap-3 max-sm:py-1.5',
                    )}
                  >
                    {/* One box, so that the value stays in one column of the grid. */}
                    <div className="max-sm:wrap-anywhere">{row[key]}</div>
                  </Cell>
                )
              })}
            </TableRow>
          ))}
        </TableBody>
      </table>
    </div>
  )
}
