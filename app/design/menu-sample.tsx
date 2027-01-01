'use client'

import type { ReactNode } from 'react'
import { NavigationMenu } from '@/components/ui/navigation-menu'

/** Like the site menu, it opens on a press or a key, never because the pointer passes by. */
export function PressMenu({ children }: { children: ReactNode }) {
  return (
    <NavigationMenu
      aria-label="Sample menu"
      onValueChange={(_value, details) => {
        if (details.reason === 'trigger-hover') details.cancel()
      }}
    >
      {children}
    </NavigationMenu>
  )
}
