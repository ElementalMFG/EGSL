import type { ReactNode } from 'react'
import { cn } from 'cn'
import { ArrowUpRightIcon } from 'lucide-react'
import { OwnerTodo } from '@/components/blocks/owner-todo'
import { phoneHref } from '@/lib/settings/contact'
import type { PublicSettings } from '@/lib/settings/public-settings'

type Look = { className?: string; todoClassName?: string }

/** The number as a call link, or the owner's TODO while it is missing. */
export function PhoneLink({
  phone,
  children = phone,
  className,
  todoClassName,
}: Look & { phone: string | null; children?: ReactNode }) {
  if (!phone) return <OwnerTodo what="phone number" className={todoClassName} />
  return (
    <a href={phoneHref(phone)} className={cn('hover:text-brand', className)}>
      {children}
    </a>
  )
}

/** The address as a mail link, or the owner's TODO while it is missing. */
export function EmailLink({ email, className, todoClassName }: Look & { email: string | null }) {
  if (!email) return <OwnerTodo what="email address" className={todoClassName} />
  return (
    <a href={`mailto:${email}`} className={cn('hover:text-brand wrap-anywhere', className)}>
      {email}
    </a>
  )
}

type Profile = { label: string; href: string }

/** The social profiles that are set and valid. */
export function socialProfiles({ facebook, instagram }: PublicSettings): Profile[] {
  return [
    { label: 'Facebook', href: facebook },
    { label: 'Instagram', href: instagram },
  ].filter((profile): profile is Profile => profile.href !== null)
}

export function ProfileLink({ label, href, className }: Profile & { className?: string }) {
  return (
    <a href={href} className={cn('hover:text-brand inline-flex items-center gap-1', className)}>
      {label}
      <ArrowUpRightIcon aria-hidden="true" className="text-brand size-4" />
    </a>
  )
}
