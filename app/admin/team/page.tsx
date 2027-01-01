import type { ReactNode } from 'react'
import type { Metadata } from 'next'
import { AddAdminForm, Admins, type AdminRow } from '@/components/admin/admins'
import { CodeApps } from '@/components/admin/code-apps'
import { AddAppForm } from '@/components/auth/add-app-form'
import { NewEachVisit } from '@/components/auth/new-each-visit'
import { Notice } from '@/components/blocks/notice'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { AdminPage } from '@/components/shell/admin-frame'
import { Badge } from '@/components/ui/badge'
import { requireAdmin } from '@/lib/auth/access'
import { SAYS } from '@/lib/auth/form-state'
import { inWords } from '@/lib/settings/moment'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Team' }
export const instant = false

/** As many as somebody reads. The history keeps 90 days. */
const EVENTS = 20
const HISTORY_MS = 90 * 86_400_000

const PAUSED: Record<string, string> = {
  password: 'Password',
  code: 'Code from an email',
  link: 'Link from an email',
  app_code: 'App code',
  setup_code: 'Set-up code',
}

/** What the database answered, or the error page. Its message would say more than anybody should read. */
async function rowsOf<Row>(what: string, call: PromiseLike<{ data: Row[] | null; error: unknown }>) {
  const { data, error } = await call
  if (error || !data) throw new Error(`Reading ${what} failed`)
  return data
}

async function readTeam(me: string) {
  const supabase = await createServerSupabase()
  const [admins, events, zone] = await Promise.all([
    rowsOf(
      'the admins',
      supabase
        .from('admin_users')
        .select('user_id, created_at, setup_done_at, admin_apps(factor_id, name, added_at)')
        .order('created_at'),
    ),
    rowsOf(
      'the history',
      supabase
        .from('sign_in_events')
        .select('id, at, kind, result, device, user_id')
        .or('result.eq.paused,new_device.is.true')
        .order('at', { ascending: false })
        .limit(EVENTS),
    ),
    supabase
      .from('business_settings')
      .select('value')
      .eq('key', 'business.timezone')
      .eq('status', 'set')
      .maybeSingle(),
  ])
  const when = (at: string) => inWords(at, zone.data?.value, 'short')

  const ids = new Set([...admins, ...events].flatMap(({ user_id: id }) => id ?? []))
  const [people, signIns] = await Promise.all([
    rowsOf(
      'the people',
      supabase
        .from('customers')
        .select('id, name, email')
        .in('id', [...ids]),
    ),
    Promise.all(
      admins.map(async ({ user_id: id }) => {
        const [last] = await rowsOf(
          'the last sign-in',
          supabase
            .from('sign_in_events')
            .select('at')
            .eq('user_id', id)
            .eq('kind', 'app_code')
            .eq('result', 'ok')
            .order('at', { ascending: false })
            .limit(1),
        )
        return [id, last?.at] as const
      }),
    ),
  ])
  const personOf = new Map(people.map((person) => [person.id, person]))
  const lastOf = new Map(signIns)

  return {
    admins: admins.map((admin): AdminRow => {
      const person = personOf.get(admin.user_id)
      const last = lastOf.get(admin.user_id)
      const isOld = Date.now() - Date.parse(admin.created_at) > HISTORY_MS
      return {
        id: admin.user_id,
        email: person?.email ?? 'No confirmed address',
        name: person?.name ?? null,
        isMe: admin.user_id === me,
        finished: admin.setup_done_at !== null,
        apps: admin.admin_apps.length,
        lastSignIn: last ? when(last) : isOld ? 'Not in the last 90 days' : 'Never',
      }
    }),
    apps: admins
      .filter(({ user_id: id }) => id === me)
      .flatMap(({ admin_apps: apps }) => apps)
      .toSorted((a, b) => a.added_at.localeCompare(b.added_at))
      .map(({ factor_id: id, name, added_at: at }) => ({ id, name, added: when(at) })),
    events: events.map((event) => ({
      id: String(event.id),
      who: event.user_id
        ? (personOf.get(event.user_id)?.email ?? 'No confirmed address')
        : event.result === 'paused'
          ? 'An address without an account'
          : 'A deleted account',
      isPause: event.result === 'paused',
      detail:
        event.result === 'paused' ? (PAUSED[event.kind] ?? 'Sign-in') : (event.device ?? 'Unknown device'),
      when: when(event.at),
    })),
  }
}

function Panel({
  id,
  title,
  lead,
  children,
}: {
  id: string
  title: string
  lead: string
  children: ReactNode
}) {
  return (
    <section
      aria-labelledby={id}
      className="bg-card border-neon-green/30 shadow-card flex min-w-0 flex-col gap-5 rounded-md border-2 p-5 md:p-6"
    >
      <div className="flex flex-col gap-2">
        <h2 id={id} className="text-2xl">
          {title}
        </h2>
        <p className="text-muted-foreground text-pretty">{lead}</p>
      </div>
      {children}
    </section>
  )
}

/** Who can open the admin area, the admin's own code apps, and what to look at (FR-016, FR-019). */
export default async function TeamPage({ searchParams }: PageProps<'/admin/team'>) {
  const params = await searchParams
  const me = await requireAdmin()
  const { admins, apps, events } = await readTeam(me.id)
  const one = (value: unknown) => (typeof value === 'string' ? value : null)
  const [remove, reset] = [one(params.remove), one(params.reset)]
  const asked = remove
    ? { what: 'remove' as const, id: remove }
    : reset
      ? { what: 'reset' as const, id: reset }
      : null

  return (
    <AdminPage title="Team">
      <NewEachVisit>
        {apps.length === 1 && <Notice kind="warning" title={SAYS.oneApp} />}
        <Admins rows={admins} asked={asked} />
        <div className="grid items-start gap-8 xl:grid-cols-2">
          <Panel
            id="add-admin"
            title="Add an admin"
            lead="They need an account with a confirmed email address first. You then get a set-up code to tell them."
          >
            <AddAdminForm titleId="add-admin" />
          </Panel>
          <Panel
            id="own-apps"
            title="Your code apps"
            lead="Keep two, on two devices. If you lose one, the other still lets you in."
          >
            <CodeApps titleId="own-apps" apps={apps} asked={one(params.app)} />
            <h3 id="add-app" className="text-xl">
              Add a code app
            </h3>
            <AddAppForm aria-labelledby="add-app" />
          </Panel>
        </div>
        {events.length > 0 ? (
          <div className="flex flex-col gap-3">
            <ResponsiveTable
              caption="New devices and pauses"
              columns={[
                { key: 'who', label: 'Email' },
                { key: 'what', label: 'What' },
                { key: 'detail', label: 'Details' },
                { key: 'when', label: 'When' },
              ]}
              rows={events.map(({ isPause, who, ...event }) => ({
                ...event,
                who: <span className="wrap-anywhere">{who}</span>,
                what: (
                  <Badge variant={isPause ? 'destructive' : 'secondary'}>
                    {isPause ? 'Paused' : 'New device'}
                  </Badge>
                ),
              }))}
            />
            <p className="text-muted-foreground max-w-prose">
              Paused means five wrong tries, and nobody got in that way. If you do not know a new device of
              yours, set a new password.
            </p>
          </div>
        ) : (
          <section aria-labelledby="events" className="flex flex-col gap-2">
            <h2 id="events" className="text-2xl">
              New devices and pauses
            </h2>
            <p className="text-muted-foreground">Nothing so far.</p>
          </section>
        )}
      </NewEachVisit>
    </AdminPage>
  )
}
