import { AccountList, AccountMenu } from '@/components/auth/account-menu'
import { SignInLinks } from '@/components/auth/sign-in-links'
import { SignedInNote } from '@/components/auth/signed-in-note'
import type { ShownAccount } from '@/lib/auth/shown-account'

// What the frame shows once it is known who is asking, and what keeps the place until then.

type Props = { account: ShownAccount | null }

/** For the row of the header. */
export function AccountInRowView({ account }: Props) {
  if (!account) return <SignInLinks />
  return (
    // As wide as the links, so that the menu beside it stays where it is.
    <div className="grid items-center justify-items-end *:col-start-1 *:row-start-1">
      <div className="flex items-center gap-1">
        <SignInLinks className="invisible" />
      </div>
      <AccountMenu email={account.email} isAdmin={account.isAdmin} />
    </div>
  )
}

/** For the phone menu. */
export const AccountInMenuView = ({ account }: Props) =>
  account ? <AccountList email={account.email} isAdmin={account.isAdmin} /> : <SignInLinks />

/** Below the header, once: what just worked, and whose account it is. */
export const AccountNoteView = ({ account }: Props) =>
  account?.note ? <SignedInNote email={account.email} note={account.note} /> : null

/**
 * The links themselves, unseen, so nothing jumps. Without scripts nothing would take their place: there they show, and
 * lead on whoever is signed in already.
 */
export const AccountStandIn = () => <SignInLinks className="invisible noscript:visible" />
