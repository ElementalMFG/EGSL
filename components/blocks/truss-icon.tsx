import type { ComponentProps } from 'react'

/** A piece of truss on two chain hooks, drawn like the icon set, which has none. */
export function TrussIcon({ strokeWidth = 2, ...props }: ComponentProps<'svg'>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M2 11h20M2 19h20M2 11v8M22 11v8" />
      <path d="m2 19 5-8 5 8 5-8 5 8" />
      <path d="M7 11V6.5a1.75 1.75 0 1 0-1.75-1.75M17 11V6.5a1.75 1.75 0 1 1 1.75-1.75" />
    </svg>
  )
}
