import { isIPv4, isIPv6 } from 'node:net'

/**
 * Server Actions cannot see the address of the connection. Everybody without a trustworthy address
 * shares this one and its count, so a missing or forged header never gives a visitor a fresh count.
 */
export const UNKNOWN_VISITOR = '0.0.0.0'

/**
 * The address that the limits count by, as a plain address: the database column and the sign-in
 * service both take it. An IPv6 address stands for its /64, because one household owns all of it.
 */
export function visitorOf(
  headers: Headers,
  options: { onVercel: boolean; trustProxyHeader: boolean },
): { ip: string } {
  const header =
    // Only Vercel overwrites its own header; anywhere else a visitor can type it.
    (options.onVercel ? headers.get('x-vercel-forwarded-for') : null) ??
    (options.trustProxyHeader ? headers.get('x-forwarded-for') : null)
  // The nearest proxy appends its entry; the earlier ones can be typed by the visitor.
  return { ip: normalAddress(header?.split(',').at(-1)?.trim() ?? '') }
}

function normalAddress(text: string): string {
  const bare = text
    .replace(/^\[(.*)\](?::\d+)?$/, '$1')
    .replace(/^([\d.]+):\d+$/, '$1')
    .replace(/%.*$/, '')
  if (isIPv4(bare)) return bare
  if (!isIPv6(bare)) return UNKNOWN_VISITOR

  const groups = ipv6Groups(bare)
  const [a = 0, b = 0] = groups.slice(6)
  // ::ffff:a.b.c.d is an IPv4 visitor; as IPv6 all of them would share one /64.
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return [a >> 8, a & 255, b >> 8, b & 255].join('.')
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(':')}::`
}

/** The eight numbers of a valid IPv6 address. */
function ipv6Groups(address: string): number[] {
  // The URL class writes every form, also one that ends in an IPv4 address, in hexadecimal groups.
  const [head = '', tail] = new URL(`http://[${address}]`).hostname.slice(1, -1).split('::')
  const numbers = (part: string) => (part === '' ? [] : part.split(':').map((group) => parseInt(group, 16)))
  const start = numbers(head)
  const end = numbers(tail ?? '')
  return [...start, ...Array<number>(8 - start.length - end.length).fill(0), ...end]
}
