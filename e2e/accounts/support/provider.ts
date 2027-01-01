import { PROVIDER_PORT } from './stack.ts'

type Microsoft =
  | {
      email: string
      name?: string
      subject?: string
      /** What Microsoft says about the address in `xms_edov`; left out, it says nothing. */
      edov?: boolean
    }
  | { error: 'access_denied' }

/** Says what happens at the stand-in the next time somebody is sent there. */
export async function nextAtMicrosoft(person: Microsoft): Promise<void> {
  const response = await fetch(`http://127.0.0.1:${PROVIDER_PORT}/__test/person`, {
    method: 'PUT',
    body: JSON.stringify(person),
  })
  if (!response.ok) throw new Error(`The stand-in provider answered ${response.status}`)
}
