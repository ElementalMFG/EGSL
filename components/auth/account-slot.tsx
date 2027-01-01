import { Suspense } from 'react'
import {
  AccountInMenuView,
  AccountInRowView,
  AccountNoteView,
  AccountStandIn,
} from '@/components/auth/account-views'
import { readShownAccount } from '@/lib/auth/shown-account'

// The account in the public frame (US7 scenario 1). Only this part waits for who is asking, so the page around it
// is ready at once, and the same for everybody.

const InRow = async () => <AccountInRowView account={await readShownAccount()} />
const InMenu = async () => <AccountInMenuView account={await readShownAccount()} />
const Note = async () => <AccountNoteView account={await readShownAccount()} />

/** For the row of the header. */
export const AccountSlot = () => (
  <Suspense fallback={<AccountStandIn />}>
    <InRow />
  </Suspense>
)

/** For the phone menu. */
export const AccountInMenu = () => (
  <Suspense fallback={<AccountStandIn />}>
    <InMenu />
  </Suspense>
)

export const AccountNote = () => (
  <Suspense>
    <Note />
  </Suspense>
)
