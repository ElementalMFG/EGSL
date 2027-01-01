/**
 * Why a job did not work, in words of ours: they are kept in the list of jobs and in the server's log. Never put
 * in what came from a person or from another service, such as the message of an error.
 */
export class JobFault extends Error {}

/** The words for any error. Of an error that is not ours only its kind is told. */
export const faultWords = (error: unknown): string =>
  error instanceof JobFault
    ? error.message
    : `unexpected fault (${error instanceof Error ? error.constructor.name : typeof error})`
