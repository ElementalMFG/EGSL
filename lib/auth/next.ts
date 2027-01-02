/** Where a person lands when there is no page to return to, or a wrong one. */
const FALLBACK = '/customer'

// Longer than any page of this site; the value travels through forms and addresses.
const MAX_LENGTH = 2000

// Browsers drop tabs and line ends, read a backslash as a slash, and read `//` as another website.
const FORBIDDEN = /[\p{Cc}\\]|\/\//u

/** The path to return to after signing in: always a path of this site (FR-004). */
export function safeNext(value: unknown, siteOrigin: string): string {
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return FALLBACK
  if (!value.startsWith('/') || FORBIDDEN.test(value)) return FALLBACK

  const { origin } = new URL(siteOrigin)
  if (!URL.canParse(value, origin)) return FALLBACK
  const url = new URL(value, origin)
  const path = url.pathname + url.search + url.hash
  // Checked again on what is returned: parsing resolves `.` and `..`, and encoding makes it longer.
  if (url.origin !== origin || path.length > MAX_LENGTH || FORBIDDEN.test(path)) return FALLBACK
  return path
}
