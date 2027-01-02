import type { Metadata } from 'next'
import Link from 'next/link'
import { SearchIcon } from 'lucide-react'
import { ChangeEmail, SendReset } from '@/components/admin/customers'
import { TextField } from '@/components/auth/text-field'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { AdminPage } from '@/components/shell/admin-frame'
import { Button, buttonVariants } from '@/components/ui/button'
import { requireAdmin } from '@/lib/auth/access'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Customers' }
export const instant = false

const PAGE = '/admin/customers'
/** The database never gives more. */
const MOST = 20

/** Admins are not among them (FR-021). */
async function findCustomers(text: string) {
  if (!text) return []
  const supabase = await createServerSupabase()
  const { data, error } = await supabase.rpc('find_customers', { p_text: text })
  if (error) throw new Error('Searching the customers failed')
  return data
}

/** Helps a customer who cannot sign in: a new password, or another email address (FR-021). */
export default async function CustomersPage({ searchParams }: PageProps<'/admin/customers'>) {
  const params = await searchParams
  await requireAdmin()
  const one = (value: unknown) => (typeof value === 'string' ? value.slice(0, 320) : '')
  const text = one(params.q).trim()
  const found = await findCustomers(text)
  const list = `${PAGE}?${new URLSearchParams({ q: text })}`
  const asked = found.find(({ id }) => id === one(params.change))

  return (
    <AdminPage title="Customers">
      <form action={PAGE} role="search" className="flex max-w-2xl flex-col items-start gap-3 sm:flex-row">
        <div className="w-full min-w-0 sm:flex-1">
          <TextField
            key={text}
            label="Search customers"
            name="q"
            type="search"
            // Sent empty, it clears the list.
            required={false}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={one(params.q)}
            hint="A part of the name or the email address."
          />
        </div>
        {/* Level with the field, below its label. */}
        <Button type="submit" size="lg" className="sm:mt-7">
          <SearchIcon aria-hidden="true" />
          Search
        </Button>
      </form>
      {text && found.length === 0 && (
        <p className="text-lg">No customers found. Try a shorter part of the name or the address.</p>
      )}
      {found.length > 0 && (
        <>
          <p className="text-muted-foreground max-w-prose">
            First make sure that it is really them, for example by calling a number you knew before, never one
            given in the request.
          </p>
          <ResponsiveTable
            caption="Customers"
            columns={[
              { key: 'email', label: 'Email' },
              { key: 'name', label: 'Name' },
              { key: 'help', label: 'Help' },
            ]}
            rows={found.map(({ id, email, name }) => ({
              id,
              email: (
                <span id={`email-${id}`} className="wrap-anywhere">
                  {email}
                </span>
              ),
              name: name ?? <span className="text-muted-foreground">No name yet</span>,
              help: (
                <div className="flex flex-wrap items-start gap-2">
                  <SendReset id={id} describedBy={`email-${id}`} />
                  <Link
                    href={`${list}&change=${id}`}
                    scroll={false}
                    prefetch={false}
                    aria-describedby={`email-${id}`}
                    className={buttonVariants({
                      variant: 'outline',
                      className: 'h-auto min-h-11 max-w-full py-1 whitespace-normal md:h-auto',
                    })}
                  >
                    Change email
                  </Link>
                </div>
              ),
            }))}
          />
          {found.length >= MOST && (
            <p className="text-muted-foreground">There may be more. Type more of the name or the address.</p>
          )}
          {asked && <ChangeEmail key={asked.id} customer={asked} back={list} />}
        </>
      )}
    </AdminPage>
  )
}
