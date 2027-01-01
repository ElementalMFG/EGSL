// Safe to import in client components: keep server code and secrets out of this file.

/** The call link for a phone number: its digits, with a leading `+` only when the number has one. */
export function phoneHref(phone: string): string {
  const plus = /^[^0-9]*\+/.test(phone) ? '+' : ''
  return `tel:${plus}${phone.replace(/[^0-9]/g, '')}`
}
