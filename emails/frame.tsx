import type { ReactNode } from 'react'
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'react-email'
import { phoneHref } from '@/lib/settings/contact'

// The one look of every email: the dark page, the green of the site, one main button. Mail programs read
// neither our stylesheet nor variables, so the colours of app/globals.css stand here again
// (tests/email/emails.test.tsx compares them).

const PAGE = '#000000'
const CARD = '#0a0a0a'
const LINE = '#262626'
const TEXT = '#fafafa'
const QUIET = '#a3a3a3'
const GREEN = '#00ff88'
const CYAN = '#06b6d4'
const ON_GREEN = '#000000'

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

/** What the business says about itself in the settings. What is missing is left out. */
export type Sender = { name: string; phone: string | null; email: string | null; siteUrl: string }

export type Content = {
  /** Never with a code: subjects show on locked screens. */
  subject: string
  /** The line that lists of emails show after the subject. Never with a code either. */
  preview: string
  title: string
  children: ReactNode
  /** From an email that signs in: eight digits. */
  code?: string
  button?: { label: string; href: string }
  /** Why it came, and what to do if it was not the person. */
  why: ReactNode
}

// Gmail alone can turn the colours round without asking, and only Gmail matches `u + .body`. There the
// background is held by a picture of one colour, and two layers turn the text back to light. Where the rule is
// not read, background and text turn together, which stays readable too: so none of this may stand inline.
// An address that a mail program makes into a link keeps the colour of its text.
const STYLES = `
:root { color-scheme: dark; supported-color-schemes: dark; }
a[x-apple-data-detectors], u + .body a { color: inherit; }
u + .body .hold { background-image: linear-gradient(${CARD}, ${CARD}); }
u + .body .hold-page { background-image: linear-gradient(${PAGE}, ${PAGE}); }
u + .body .screen { background: #000000; mix-blend-mode: screen; }
u + .body .difference { background: #000000; mix-blend-mode: difference; }
u + .body .button { background-image: linear-gradient(${GREEN}, ${GREEN}); }
u + .body .multiply { background: #ffffff; mix-blend-mode: multiply; }
u + .body .button .difference { color: #ffffff; }
`

function Words({ children }: { children: ReactNode }) {
  return (
    <div className="screen">
      <div className="difference">{children}</div>
    </div>
  )
}

const paragraph = { margin: '0 0 16px', fontSize: 16, lineHeight: '24px', color: TEXT }

export function P({ children }: { children: ReactNode }) {
  return <Text style={paragraph}>{children}</Text>
}

function Quiet({ children }: { children: ReactNode }) {
  return <Text style={{ ...paragraph, color: QUIET }}>{children}</Text>
}

/** Two groups of four to read, with a gap that is only space: copied, it is eight digits. */
function Code({ code }: { code: string }) {
  return (
    <Section style={{ margin: '8px 0 24px', border: `2px solid ${GREEN}`, borderRadius: 6 }}>
      <Words>
        <Text
          style={{
            margin: 0,
            padding: '20px 8px',
            fontSize: 36,
            lineHeight: '44px',
            fontWeight: 700,
            textAlign: 'center',
            color: TEXT,
          }}
        >
          <span>{code.slice(0, 4)}</span>
          <span style={{ paddingLeft: 12 }}>{code.slice(4)}</span>
        </Text>
      </Words>
    </Section>
  )
}

export function EmailFrame({ content, sender }: { content: Content; sender: Sender }) {
  const { subject, preview, title, children, code, button, why } = content
  const { name, phone, email, siteUrl } = sender
  const link = { color: 'inherit', textDecoration: 'underline' }

  return (
    <Html lang="en">
      <Head>
        <title>{subject}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="dark" />
        <meta name="supported-color-schemes" content="dark" />
        <meta name="format-detection" content="telephone=no, date=no, address=no, email=no" />
        <style dangerouslySetInnerHTML={{ __html: STYLES }} />
      </Head>
      <Body
        className="body hold-page"
        // The attribute too, for programs that drop the styles of this element.
        {...{ bgcolor: PAGE }}
        style={{ margin: 0, padding: 0, backgroundColor: PAGE, color: TEXT, fontFamily: FONT }}
      >
        <Preview useTitleTag={false}>{preview}</Preview>
        <Container
          {...{ bgcolor: PAGE }}
          className="hold-page"
          style={{ maxWidth: 600, backgroundColor: PAGE, padding: '24px 12px' }}
        >
          <Section style={{ margin: '0 0 20px' }}>
            {/* With pictures off, its text stands there instead and carries the name. */}
            <Img
              src={new URL('/brand/eg-wordmark.png', siteUrl).href}
              alt={name}
              width={320}
              style={{
                width: '100%',
                maxWidth: 320,
                height: 'auto',
                margin: '0 auto',
                fontSize: 26,
                lineHeight: '34px',
                fontWeight: 700,
                textAlign: 'center',
                color: TEXT,
              }}
            />
          </Section>

          <Section
            {...{ bgcolor: CARD }}
            className="hold"
            style={{ backgroundColor: CARD, border: `1px solid ${LINE}`, borderRadius: 6 }}
          >
            {/* The bar in the colours of the brand. It holds no text, so a gradient does no harm. */}
            <div
              style={{
                height: 4,
                fontSize: 0,
                lineHeight: '4px',
                backgroundColor: GREEN,
                backgroundImage: `linear-gradient(90deg, ${GREEN}, ${CYAN})`,
              }}
            />
            <div style={{ padding: '28px 20px 12px' }}>
              <Words>
                <Heading
                  as="h1"
                  style={{
                    margin: '0 0 16px',
                    fontSize: 26,
                    lineHeight: '32px',
                    fontWeight: 700,
                    color: TEXT,
                  }}
                >
                  {title}
                </Heading>
                {children}
              </Words>
              {code && <Code code={code} />}
              {button && (
                <>
                  <Section style={{ margin: '8px 0 20px' }}>
                    <Button
                      href={button.href}
                      className="button"
                      style={{
                        backgroundColor: GREEN,
                        color: ON_GREEN,
                        borderRadius: 4,
                        padding: '14px 28px',
                        fontSize: 18,
                        fontWeight: 700,
                      }}
                    >
                      <span className="multiply" style={{ display: 'inline-block' }}>
                        <span className="difference" style={{ display: 'inline-block' }}>
                          {button.label}
                        </span>
                      </span>
                    </Button>
                  </Section>
                  {/* In the text version the button is a link already. */}
                  <div data-skip-in-text="true">
                    <Words>
                      <Quiet>
                        If the button does not work, open this link:
                        <br />
                        <Link href={button.href} style={{ ...link, wordBreak: 'break-all' }}>
                          {button.href}
                        </Link>
                      </Quiet>
                    </Words>
                  </div>
                </>
              )}
              <Words>
                <Hr style={{ margin: '8px 0 20px', border: 'none', borderTop: `1px solid ${LINE}` }} />
                <Quiet>{why}</Quiet>
              </Words>
            </div>
          </Section>

          <Section style={{ padding: '20px 8px 0' }}>
            <Words>
              <Text style={{ ...paragraph, margin: 0, textAlign: 'center', color: QUIET }}>
                {name}
                {phone && (
                  <>
                    <br />
                    <Link href={phoneHref(phone)} style={link}>
                      {phone}
                    </Link>
                  </>
                )}
                {email && (
                  <>
                    <br />
                    <Link href={`mailto:${email}`} style={link}>
                      {email}
                    </Link>
                  </>
                )}
                <br />
                <Link href={siteUrl} style={link}>
                  {siteUrl}
                </Link>
              </Text>
            </Words>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
