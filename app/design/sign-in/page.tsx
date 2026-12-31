import type { Metadata } from 'next'
import { AuthFrame } from '@/components/shell/auth-frame'
import { SiteFrame } from '@/components/shell/site-frame'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { assertReferencePage } from '@/lib/design/reference-page'
import { readPublicSettings } from '@/lib/settings/public-settings'

export const metadata: Metadata = { title: 'Sign-in frame' }

// The frame waits for the settings, as in app/(site)/layout.tsx.
export const instant = false

/** The sign-in frame with a sample form that sends nothing. 006 builds the real one (FR-020). */
export default async function SignInFramePage() {
  assertReferencePage()

  return (
    <SiteFrame settings={await readPublicSettings()}>
      <AuthFrame
        title="Sample sign-in"
        description="The frame of every sign-in page. This form sends nothing."
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="sample-email">Sample email field</FieldLabel>
            <Input id="sample-email" type="email" aria-describedby="sample-email-hint" />
            <FieldDescription id="sample-email-hint">A hint sits below the field.</FieldDescription>
          </Field>
          <Button size="lg" className="w-full">
            Sample main button
          </Button>
          <Button variant="ghost" className="w-full">
            Sample third button
          </Button>
        </FieldGroup>
      </AuthFrame>
    </SiteFrame>
  )
}
