import 'server-only'

// Only the shape, for lib/auth/service.ts. T021 writes the emails and the two ways out.

/** The emails that strangers can ask for. The same names as in email_passes_gate() in the database. */
export type CodeEmailKind = 'sign_in' | 'sign_up' | 'account_exists' | 'reset'

export type EmailProps = Record<CodeEmailKind, { code: string; link: string }>
export type EmailKind = keyof EmailProps

export async function sendEmail<Kind extends EmailKind>(
  _kind: Kind,
  _to: string,
  _props: EmailProps[Kind],
  _options: { key: string },
): Promise<'sent' | 'failed'> {
  throw new Error('not built yet')
}
