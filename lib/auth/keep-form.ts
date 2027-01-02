// A session can end while somebody types. The form is then sent, and the answer is the sign-in page. What they had
// typed waits in this tab until they are back (specs/006 research R14). Only the fields that a form names are kept.

const LIMIT_MS = 60 * 60_000
const PREFIX = 'eg-form:'
const keyOf = (name: string) => `${PREFIX}${name}`

type Typed = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
const isBox = (field: Typed): field is HTMLInputElement =>
  field instanceof HTMLInputElement && (field.type === 'checkbox' || field.type === 'radio')

/** A second lock: no password, code or file is kept, even when a form names its field. */
const isSecret = (field: Typed) =>
  /password|one-time-code/.test(field.autocomplete) || /^(password|hidden|file)$/.test(field.type)

const fieldsOf = (form: HTMLFormElement, names: readonly string[]) =>
  [...form.elements].filter(
    (field): field is Typed =>
      (field instanceof HTMLInputElement ||
        field instanceof HTMLTextAreaElement ||
        field instanceof HTMLSelectElement) &&
      names.includes(field.name) &&
      !isSecret(field),
  )

/** A browser can refuse to keep anything; then the form works as any other. */
function trying<T>(work: () => T): T | null {
  try {
    return work()
  } catch {
    return null
  }
}

/** When the form is sent. `name` stands for this form on the whole site, `person` is the id of who is signed in. */
export function keepTyped(
  name: string,
  names: readonly string[],
  form: HTMLFormElement,
  person?: string,
): void {
  const typed = fieldsOf(form, names).map((field) => [
    field.name,
    isBox(field) ? field.checked : field.value,
    field.value,
  ])
  trying(() => sessionStorage.setItem(keyOf(name), JSON.stringify({ at: Date.now(), person, typed })))
}

/** When the form is shown. It stays kept until the form is answered: the page can be drawn more than once. */
export function putBack(
  name: string,
  names: readonly string[],
  form: HTMLFormElement,
  person?: string,
): void {
  trying(() => {
    const kept = JSON.parse(sessionStorage.getItem(keyOf(name)) ?? 'null') as {
      at: number
      person?: string
      typed: [string, string | boolean, string][]
    } | null
    if (!kept) return
    // Somebody else can have signed in meanwhile.
    if (!(Date.now() - kept.at < LIMIT_MS) || kept.person !== person) return dropKept(name)
    for (const field of fieldsOf(form, names)) {
      const typed = kept.typed.find(
        ([of, , value]) => of === field.name && (!isBox(field) || value === field.value),
      )?.[1]
      if (isBox(field)) field.checked = typed === true
      else if (typeof typed === 'string') field.value = typed
    }
  })
}

/** When the form was answered, whatever the answer. */
export function dropKept(name: string): void {
  trying(() => sessionStorage.removeItem(keyOf(name)))
}

/** At signing out: others may use the computer next. */
export function forgetForms(): void {
  trying(() => {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key)
  })
}
