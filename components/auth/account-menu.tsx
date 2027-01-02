'use client'

import { useId, useRef } from 'react'
import Link from 'next/link'
import { LogOutIcon, ShieldCheckIcon, UserIcon } from 'lucide-react'
import { SignOutForm } from '@/components/auth/sign-out-form'
import { useEarlyPress } from '@/components/shell/early-press'
import { useFoldedMenu } from '@/components/shell/use-folded-menu'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuLinkItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

type Person = {
  /** Says whose account it is: a stranger can send a link that opens one of their own (research R14). */
  email: string
  isAdmin: boolean
}

const entriesFor = ({ isAdmin }: Person) => [
  { href: '/customer', label: 'My account', Icon: UserIcon },
  ...(isAdmin ? [{ href: '/admin', label: 'Admin', Icon: ShieldCheckIcon }] : []),
]

/** From here on the row has room for it: the same width as the `lg:` class of the header. */
const WIDE = '(min-width: 64rem)'

/** The account in the row of the header. */
export function AccountMenu(person: Person) {
  const button = useRef<HTMLButtonElement>(null)
  const signOut = useId()
  const { open, setOpen } = useFoldedMenu(WIDE)
  useEarlyPress(button)

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          ref={button}
          render={<Button variant="ghost" className="text-sm md:min-h-10 xl:px-2" />}
        >
          <UserIcon aria-hidden="true" />
          Account
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              Signed in as <span className="text-foreground block wrap-anywhere">{person.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {entriesFor(person).map(({ href, label, Icon }) => (
              <DropdownMenuLinkItem key={href} closeOnClick render={<Link href={href} prefetch={false} />}>
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuLinkItem>
            ))}
            <DropdownMenuSeparator />
            {/* It stays open, or the button would be gone before it could send its form. */}
            <DropdownMenuItem
              closeOnClick={false}
              nativeButton
              render={<button type="submit" form={signOut} />}
            >
              <LogOutIcon aria-hidden="true" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <SignOutForm id={signOut} hidden />
    </>
  )
}

const ENTRY =
  'hover:bg-muted flex min-h-11 w-full items-center gap-3 rounded-sm px-3 text-left -outline-offset-2 [&>svg]:size-5 [&>svg]:shrink-0'

/** The same in the phone menu, which is open already: a list, without a second menu inside it. */
export function AccountList(person: Person) {
  return (
    <div className="border-border -mx-3 w-[calc(100%+1.5rem)] border-b pb-3">
      <p className="text-muted-foreground px-3 pb-2 text-sm">
        Signed in as <span className="text-foreground block text-base wrap-anywhere">{person.email}</span>
      </p>
      <ul aria-label="Account">
        {entriesFor(person).map(({ href, label, Icon }) => (
          <li key={href}>
            <Link href={href} prefetch={false} className={ENTRY}>
              <Icon aria-hidden="true" />
              {label}
            </Link>
          </li>
        ))}
        <li>
          <SignOutForm>
            <button type="submit" className={ENTRY}>
              <LogOutIcon aria-hidden="true" />
              Sign out
            </button>
          </SignOutForm>
        </li>
      </ul>
    </div>
  )
}
