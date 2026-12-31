'use client'

import { PhoneIcon } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { phoneHref } from '@/lib/settings/contact'

/**
 * The phone number in the header (FR-002). It is written out where the row has room. Below 360 pixels, and
 * beside the wide menu until 90rem, only the icon shows: the number is then its name, and appears when it is
 * pointed at or has keyboard focus. On phones a long number, or one with wider text spacing, goes onto two
 * lines before anything else in the row gives way.
 */
export function CallLink({ phone }: { phone: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<a href={phoneHref(phone)} />}
        className="hover:text-brand flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-sm text-sm font-medium transition-colors max-md:shrink-[99999] max-md:text-center max-md:text-balance md:shrink-0 md:whitespace-nowrap md:max-xl:text-base xl:min-h-10 xl:min-w-10"
      >
        <PhoneIcon aria-hidden="true" className="text-brand size-5 shrink-0 min-[360px]:max-md:hidden" />
        <span className="max-[360px]:sr-only xl:max-[90rem]:sr-only">{phone}</span>
      </TooltipTrigger>
      <TooltipContent className="min-[360px]:max-xl:hidden min-[90rem]:hidden">{phone}</TooltipContent>
    </Tooltip>
  )
}
