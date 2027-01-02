// By itself, without the settings: the header of every page reads it, also in the browser.

/** Set for a moment, so that the next page says once what just happened, and whose account it is (research R14). */
export const NOTE_COOKIE = 'eg-note'
export const NOTE_SECONDS = 60

/** What can have happened, and the sentence for it. "Signed in as" follows in every case. */
export const NOTES = {
  link: null,
  registered: 'Your account was created.',
  password: 'Your password was changed.',
} as const
export type Note = keyof typeof NOTES

/** Anybody can write a cookie, so every other value is none. */
export const noteOf = (value: string | undefined): Note | null =>
  value !== undefined && Object.hasOwn(NOTES, value) ? (value as Note) : null
