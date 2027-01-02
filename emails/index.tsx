import { plainTextSelectors, render, toPlainText } from 'react-email'
import { type Content, EmailFrame, P, type Sender } from './frame'

// Every email of sign-in and accounts (specs/006 FR-023): its words and what it needs to know. A later feature
// adds its props here and its text below. The rules: say why it came and what to do if it was not the person;
// no news or advertising; no text typed by a person, so nobody is greeted by name; no code in a subject.

export type { Sender }

/** The code and the link of an email that signs in. */
type Code = { code: string; link: string }
type Nothing = Record<string, never>
/** A change to an admin. `about` and `by` are the address of an admin or words of ours. */
type AdminChange = { about: string; self: boolean; by: string }

export type EmailProps = {
  sign_in: Code
  sign_up: Code
  account_exists: Code
  reset: Code
  /** To an address that is to become the one of an account. */
  new_address: { link: string }
  password_changed: { signOutLink: string }
  provider_added: { provider: string }
  /** To the address that was given up. */
  email_changed: Nothing
  new_device: { when: string | null; device: string | null; signOutLink: string }
  welcome: Nothing
  /** `app_code` goes to every admin and names the one it is about. */
  pause_notice: { of: 'password' } | { of: 'app_code'; about: string; self: boolean }
  admin_added: AdminChange
  admin_removed: AdminChange
  admin_reset: AdminChange
  admin_app_changed: Omit<AdminChange, 'by'> & { change: 'added' | 'removed' | 'finished' | null }
  setup_code_dead: Omit<AdminChange, 'by'>
  email_allowance: Nothing
  provider_key_ends: { provider: string; date: string; ended: boolean }
}
export type EmailKind = keyof EmailProps

const ONE_HOUR = 'The code and the link work once and for one hour.'
const NOT_ASKED = 'If you did not ask for it, you can ignore it: without this email nobody gets in.'

const team = ({ siteUrl }: Sender) => ({
  label: 'Open the Team page',
  href: new URL('/admin/team', siteUrl).href,
})
const resetButton = ({ siteUrl }: Sender) => ({
  label: 'Set a new password',
  href: new URL('/reset-password', siteUrl).href,
})
const TO_ADMINS = 'You get this email because you are an admin. Every admin hears about changes like this.'
const CHECK = 'If you do not know about this, open the Team page now and ask the other admins.'

const WRITE: { [Kind in EmailKind]: (props: EmailProps[Kind], sender: Sender) => Content } = {
  sign_in: ({ code, link }) => ({
    subject: 'Your code and link to sign in',
    preview: 'Type the code, or press the button. Both work for one hour.',
    title: 'Sign in',
    children: <P>Type this code on the sign-in page, or press the button. {ONE_HOUR}</P>,
    code,
    button: { label: 'Sign in', href: link },
    why: `You get this email because somebody asked to sign in with this address. ${NOT_ASKED} Never give the code to anybody.`,
  }),
  sign_up: ({ code, link }) => ({
    subject: 'Confirm your email address',
    preview: 'One step, and your account is ready. The code and the link work for one hour.',
    title: 'Confirm your email address',
    children: <P>Type this code on the page where you started, or press the button. {ONE_HOUR}</P>,
    code,
    button: { label: 'Confirm and sign in', href: link },
    why: 'You get this email because somebody started an account with this address. If it was not you, you can ignore it: the account does not open without this email. Never give the code to anybody.',
  }),
  account_exists: ({ code, link }) => ({
    subject: 'You already have an account',
    preview: 'No need for a new one. Sign in with the code or the button.',
    title: 'You already have an account',
    children: (
      <P>
        Somebody just tried to start an account with this address, but it has one already. To sign in to it,
        type this code on the same page, or press the button. {ONE_HOUR}
      </P>
    ),
    code,
    button: { label: 'Sign in', href: link },
    why: 'You get this email because of that try. If it was not you, you can ignore it: nothing was changed, and without this email nobody gets in. Never give the code to anybody.',
  }),
  reset: ({ code, link }) => ({
    subject: 'Set a new password',
    preview: 'Type the code, or press the button. Both work for one hour.',
    title: 'Set a new password',
    children: <P>Type this code on the page where you asked for it, or press the button. {ONE_HOUR}</P>,
    code,
    button: { label: 'Set a new password', href: link },
    why: 'You get this email because somebody asked for a new password for this address. If it was not you, you can ignore it: your password stays as it is. Never give the code to anybody.',
  }),

  new_address: ({ link }) => ({
    subject: 'Confirm your new email address',
    preview: 'Press the button to use this address for your account. It works for one hour.',
    title: 'Confirm your new email address',
    children: (
      <>
        <P>
          You asked us to change the email address of your account to this one. Press the button to confirm
          it. The button works for one hour.
        </P>
        <P>Then all devices are signed out, and you sign in with this address.</P>
      </>
    ),
    button: { label: 'Confirm this address', href: link },
    why: 'You get this email because somebody gave us this address for their account. If it was not you, you can ignore it: nothing changes without this button.',
  }),

  password_changed: ({ signOutLink }) => ({
    subject: 'Your password was changed',
    preview: 'All your other devices were signed out.',
    title: 'Your password was changed',
    children: (
      <>
        <P>A new password was set for your account. All other devices were signed out.</P>
        <P>
          If it was you, there is nothing to do. If it was not you, press the button: the next page signs out
          every device and leads you to a new password. The button works for seven days.
        </P>
      </>
    ),
    button: { label: 'It was not me', href: signOutLink },
    why: 'You get this email every time your password changes, so that nobody can change it without you knowing.',
  }),
  provider_added: ({ provider }, sender) => ({
    subject: 'A new way to sign in was added',
    preview: `Your account now opens with ${provider} too.`,
    title: 'A new way to sign in',
    children: (
      <>
        <P>
          Somebody signed in to your account with {provider}. From now on it opens with {provider} too.
        </P>
        <P>
          If it was you, there is nothing to do. If it was not you, make sure that nobody else can use your{' '}
          {provider} account, and contact us.
        </P>
      </>
    ),
    button: { label: 'Contact us', href: new URL('/contact', sender.siteUrl).href },
    why: 'You get this email because every new way to sign in to your account is told to you.',
  }),
  email_changed: (_, sender) => ({
    subject: 'The email address of your account was changed',
    preview: 'This address no longer opens your account.',
    title: 'Your email address was changed',
    children: (
      <>
        <P>
          Your account now has another email address. This one no longer opens it, and all devices were signed
          out.
        </P>
        <P>If you asked for this, there is nothing to do. If you did not, contact us now.</P>
      </>
    ),
    button: { label: 'Contact us', href: new URL('/contact', sender.siteUrl).href },
    why: 'You get this email because this was the address of the account until now. It is the last one we send here about it.',
  }),
  new_device: ({ when, device, signOutLink }) => ({
    subject: 'New sign-in to your account',
    preview: 'Was it you? Then there is nothing to do.',
    title: 'New sign-in to your account',
    children: (
      <>
        <P>Somebody signed in to your account in a browser that we have not seen before.</P>
        {(when || device) && (
          <P>
            {when && <>Time: {when}</>}
            {when && device && <br />}
            {device && <>Device: {device}</>}
          </P>
        )}
        <P>
          If it was you, there is nothing to do. If it was not you, press the button: the next page signs out
          every device and leads you to a new password. The button works for seven days.
        </P>
      </>
    ),
    button: { label: 'It was not me', href: signOutLink },
    why: 'You get this email because your account was opened in a new browser. A browser whose cookies were deleted counts as new too.',
  }),
  welcome: (_, sender) => ({
    subject: 'Your account is ready',
    preview: 'How to sign in, and where to find your account.',
    title: 'Welcome',
    children: (
      <>
        <P>Your email address is confirmed, and your account is ready.</P>
        <P>
          You can always sign in with a code by email, without a password. On your account page you can set a
          password if you like one, and see when and on which device your account was opened.
        </P>
      </>
    ),
    button: { label: 'Open your account', href: new URL('/customer', sender.siteUrl).href },
    why: 'You get this email once, because an account was made with this address. If it was not you, contact us.',
  }),

  pause_notice: (props, sender) =>
    props.of === 'password'
      ? {
          subject: 'Your password was paused for a while',
          preview: 'There were too many wrong tries. Your account is safe.',
          title: 'Too many wrong passwords',
          children: (
            <>
              <P>
                Somebody typed a wrong password for your account several times. We paused the password for a
                while. Your account stays closed to them.
              </P>
              <P>
                If it was you, sign in with a code by email: that still works. If it was not you, there is
                nothing to do. If you use the same password anywhere else, set a new one.
              </P>
            </>
          ),
          button: resetButton(sender),
          why: 'You get this email at most once a day, when wrong passwords were typed for your account.',
        }
      : {
          subject: 'Admin: entering codes was paused',
          preview: 'There were too many wrong codes for an admin.',
          title: 'Too many wrong admin codes',
          children: (
            <>
              <P>
                Somebody typed wrong codes from an authenticator app several times for{' '}
                {props.self ? 'your admin account' : props.about}. Entering codes was paused for a while.
              </P>
              <P>
                {props.self
                  ? 'Was it you? Then wait a little and try again. If not, somebody knows your password: set a new one now.'
                  : 'Ask that admin whether it was them. If not, somebody knows their password, and they must set a new one now.'}
              </P>
            </>
          ),
          button: props.self ? resetButton(sender) : team(sender),
          why: 'You get this email because you are an admin. It comes at most once a day for each admin.',
        },

  admin_added: ({ about, self, by }, sender) => ({
    subject: self ? 'You are now an admin' : 'Admin: an admin was added',
    preview: self ? 'You need a set-up code to begin.' : `${about} was added.`,
    title: self ? 'You are now an admin' : 'An admin was added',
    children: self ? (
      <>
        <P>Your account was added to the admins. Added by: {by}.</P>
        <P>
          To begin, sign in with your password and type the set-up code. You get the code in person or by
          phone, never by email. Then you add two authenticator apps.
        </P>
      </>
    ) : (
      <P>
        {about} was added to the admins. Added by: {by}. They get in once they have typed their set-up code
        and added two authenticator apps.
      </P>
    ),
    button: self
      ? { label: 'Open the admin area', href: new URL('/admin', sender.siteUrl).href }
      : team(sender),
    why: self
      ? 'You get this email because your account was added. If you did not expect this, contact the person who runs the site.'
      : `${TO_ADMINS} ${CHECK}`,
  }),
  admin_removed: ({ about, self, by }, sender) => ({
    subject: self ? 'You are no longer an admin' : 'Admin: an admin was removed',
    preview: self ? 'Your own account stays.' : `${about} was removed.`,
    title: self ? 'You are no longer an admin' : 'An admin was removed',
    children: self ? (
      <P>
        Your account was removed from the admins and signed out everywhere. Removed by: {by}. You can still
        use it as a customer.
      </P>
    ) : (
      <P>
        {about} was removed from the admins and signed out everywhere. Removed by: {by}.
      </P>
    ),
    button: self ? undefined : team(sender),
    why: self
      ? 'You get this email because you were an admin. If you did not expect this, contact the other admins.'
      : `${TO_ADMINS} ${CHECK}`,
  }),
  admin_reset: ({ about, self, by }, sender) => ({
    subject: 'Admin: a new set-up was started',
    preview: self ? 'Your code apps no longer work.' : `The code apps of ${about} no longer work.`,
    title: self ? 'Your code apps were reset' : 'Code apps were reset',
    children: (
      <>
        <P>
          {self ? 'Your account' : about} got a new set-up code. Any code apps added before no longer work,
          and all devices were signed out. Started by: {by}.
        </P>
        {self && (
          <P>
            You get the set-up code in person or by phone, never by email. Sign in with your password, type
            the code, and add two authenticator apps again.
          </P>
        )}
      </>
    ),
    button: self
      ? { label: 'Open the admin area', href: new URL('/admin', sender.siteUrl).href }
      : team(sender),
    why: self
      ? 'You get this email because you are an admin. If you did not ask for this, call the other admins now: somebody may be trying to take your place.'
      : `${TO_ADMINS} ${CHECK}`,
  }),
  admin_app_changed: ({ about, self, change }, sender) => {
    const whose = self ? 'your admin account' : about
    const [subject, what] = {
      added: ['a code app was added', `An authenticator app was added to ${whose}.`],
      removed: ['a code app was removed', `An authenticator app was removed from ${whose}.`],
      finished: [
        'a set-up was finished',
        `Both authenticator apps were added to ${whose}. It can open the admin area now.`,
      ],
      unknown: ['code apps were changed', `The authenticator apps of ${whose} were changed.`],
    }[change ?? 'unknown'] as [string, string]
    return {
      subject: `Admin: ${subject}`,
      preview: `This is about ${whose}.`,
      title: change === 'finished' ? 'An admin set-up was finished' : 'Code apps were changed',
      children: <P>{what}</P>,
      button: team(sender),
      why: self
        ? 'You get this email because you are an admin. If it was not you, call the other admins now and have your code apps reset.'
        : `${TO_ADMINS} ${CHECK}`,
    }
  },
  setup_code_dead: ({ about, self }, sender) => ({
    subject: 'Admin: a set-up code no longer works',
    preview: 'It was typed wrong five times.',
    title: 'A set-up code no longer works',
    children: (
      <>
        <P>
          The set-up code of {self ? 'your account' : about} was typed wrong five times, so it ended. Nobody
          got in with it.
        </P>
        <P>
          {self
            ? 'If it was you, ask another admin for a new one. If it was not you, somebody knows your password: set a new one now.'
            : 'Ask that person whether it was them. If yes, give them a new code on the Team page. If not, somebody knows their password, and they must set a new one first.'}
        </P>
      </>
    ),
    button: self ? resetButton(sender) : team(sender),
    why: 'You get this email because you are an admin. Every admin hears about wrong set-up codes.',
  }),

  email_allowance: (_, sender) => ({
    subject: "Admin: today's emails are nearly used up",
    preview: '80% of the emails allowed today were sent.',
    title: "Today's emails are nearly used up",
    children: (
      <>
        <P>The site has sent 80% of the emails that the email service allows in a day.</P>
        <P>
          When they are used up, customers cannot get codes by email until midnight (UTC). Passwords and the
          other ways to sign in still work.
        </P>
        <P>
          On a busy day this is normal. If it happens often, the email service needs a bigger plan. If the day
          was quiet, look at the sign-ins on the Team page: somebody may be misusing the forms.
        </P>
      </>
    ),
    button: team(sender),
    why: 'You get this email because you are an admin. It comes at most once a day.',
  }),
  provider_key_ends: ({ provider, date, ended }, sender) => ({
    subject: `Admin: the key for ${provider} ${ended ? 'has ended' : 'ends soon'}`,
    preview: ended ? `It ended on ${date}.` : `It ends on ${date}.`,
    title: `The key for ${provider} ${ended ? 'has ended' : 'ends soon'}`,
    children: (
      <>
        <P>
          The key that lets customers sign in with {provider} {ended ? 'ended' : 'ends'} on {date}.{' '}
          {ended ? 'Until there is a new one' : 'Without a new one'}, that button{' '}
          {ended ? 'does not work' : 'stops working on that day'}. The other ways to sign in are not affected.
        </P>
        <P>
          Make a new key in your {provider} developer account, put it into the settings of the sign-in
          service, and enter its new end date in the settings of the site.
        </P>
      </>
    ),
    button: { label: 'Open the admin area', href: new URL('/admin', sender.siteUrl).href },
    why: 'You get this email because you are an admin. It comes once a month until the new date is entered.',
  }),
}

export const EMAIL_KINDS = Object.keys(WRITE) as EmailKind[]

const AS_TEXT = {
  selectors: [
    ...plainTextSelectors,
    { selector: 'h1', options: { uppercase: false } },
    { selector: 'a[href^="tel:"]', format: 'anchor', options: { ignoreHref: true } },
  ],
}

/** The same email for the same input, so that a repeated sending is recognised as one. */
export async function renderEmail<Kind extends EmailKind>(
  kind: Kind,
  props: EmailProps[Kind],
  sender: Sender,
): Promise<{ subject: string; html: string; text: string }> {
  const content = WRITE[kind](props, sender)
  const html = await render(<EmailFrame content={content} sender={sender} />)
  return { subject: content.subject, html, text: toPlainText(html, AS_TEXT) }
}
