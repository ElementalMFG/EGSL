import type { Metadata } from 'next'
import Link from 'next/link'
import { CheckIcon, LogOutIcon, MessageCircleIcon, SparklesIcon } from 'lucide-react'
import { ChangePasswordForm, NameForm, SignOutElsewhere } from '@/components/auth/my-account'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { LinkCard } from '@/components/blocks/link-card'
import { Notice } from '@/components/blocks/notice'
import { Panel } from '@/components/blocks/panel'
import { ResponsiveTable } from '@/components/blocks/responsive-table'
import { Button, buttonVariants } from '@/components/ui/button'
import { requireUser } from '@/lib/auth/access'
import { SAYS } from '@/lib/auth/form-state'
import { type MyAccount, readMyAccount } from '@/lib/auth/my-account'

export const metadata: Metadata = { title: 'My Account', robots: { index: false } }

// It belongs to who is asking.
export const instant = false

/** Only pages that exist. 007, 009 and 011 add theirs: equipment, a quote, a booking. */
function FirstSteps() {
  return (
    <section aria-labelledby="first-steps" className="flex flex-col gap-4">
      <h2 id="first-steps" className="text-2xl">
        First steps
      </h2>
      <LinkCard href="/" title="See what we do" icon={SparklesIcon}>
        Sound, lighting, stages and domes for your event.
      </LinkCard>
      <LinkCard href="/contact" title="Talk to us" icon={MessageCircleIcon}>
        Tell us about your event, or ask for help.
      </LinkCard>
    </section>
  )
}

function Account({ id, email, account }: { id: string; email: string; account: MyAccount }) {
  const { name, hasPassword, needsAppCode, ways, signIns } = account
  return (
    <div className="grid items-start gap-8 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-8 lg:col-span-2">
        <Panel
          id="my-name"
          title="Your name"
          lead={name ? undefined : 'Please tell us your name, so that we know who we talk to.'}
        >
          <NameForm person={id} name={name ?? ''} />
        </Panel>
        <Panel
          id="my-password"
          title="Password"
          lead={
            hasPassword
              ? 'A new password signs out all your other devices.'
              : 'You have none, and you do not need one: we can email you a code each time. To set one, we first send you an email.'
          }
        >
          {hasPassword ? (
            <ChangePasswordForm email={email} hasApps={needsAppCode} />
          ) : (
            <Link
              href="/reset-password?next=/customer"
              prefetch={false}
              className={buttonVariants({ variant: 'outline', size: 'lg', className: 'self-start' })}
            >
              Set a password
            </Link>
          )}
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-8">
        <FirstSteps />
        <Panel id="ways" title="Ways to sign in">
          <ul className="flex flex-col gap-2">
            {ways.map((way) => (
              <li key={way} className="flex items-center gap-3">
                <CheckIcon aria-hidden="true" className="text-brand size-5 shrink-0" />
                {way}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <div className="flex min-w-0 flex-col gap-5 lg:col-span-3">
        {signIns.length > 0 ? (
          <>
            <ResponsiveTable
              compact
              caption="Your last sign-ins"
              columns={[
                { key: 'when', label: 'When' },
                { key: 'how', label: 'How' },
                { key: 'device', label: 'Device' },
                { key: 'result', label: 'Result' },
              ]}
              rows={signIns.map(({ id, ...signIn }) => ({ ...signIn, id: String(id) }))}
            />
            <p className="text-muted-foreground max-w-prose">
              Was one of them not you? Sign out everywhere else, then set a new password.
            </p>
          </>
        ) : (
          <section aria-labelledby="sign-ins" className="flex flex-col gap-2">
            <h2 id="sign-ins" className="text-2xl">
              Your last sign-ins
            </h2>
            <p className="text-muted-foreground">None in the last 90 days.</p>
          </section>
        )}
        <SignOutElsewhere />
      </div>
    </div>
  )
}

/** The account of the person who is signed in (FR-015). 014 adds bookings and the profile. */
export default async function AccountPage() {
  const me = await requireUser()
  const account = await readMyAccount(me.id)

  return (
    <div className="mx-auto flex w-full max-w-[87.5rem] flex-1 flex-col gap-8 px-4 py-12 md:px-8 md:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          <h1 className="heading-gradient text-4xl md:text-5xl">My Account</h1>
          <p className="text-muted-foreground">
            Signed in as <span className="text-foreground wrap-anywhere">{me.email}</span>
          </p>
        </div>
        <SignOutForm>
          <Button type="submit" variant="outline" className="md:h-11">
            <LogOutIcon aria-hidden="true" />
            Sign out
          </Button>
        </SignOutForm>
      </div>
      {account ? (
        <Account id={me.id} email={me.email} account={account} />
      ) : (
        <Notice kind="error" title={SAYS.tryLater} />
      )}
    </div>
  )
}
