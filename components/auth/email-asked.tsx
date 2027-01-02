import { emailAsked } from '@/lib/auth/form-state'

/** The fixed sentence after an email was asked for, with the address easy to see. */
export function EmailAsked({ address }: { address: string }) {
  const sentence = emailAsked(address)
  const at = sentence.indexOf(address)
  return (
    <span className="wrap-anywhere">
      {sentence.slice(0, at)}
      <span className="text-foreground font-medium">{address}</span>
      {sentence.slice(at + address.length)}
    </span>
  )
}
