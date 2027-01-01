/**
 * Does the work, and answers only when `ms` have really passed since it began, so that the time tells nothing. The
 * clock decides, not the timer: a timer may fire early.
 */
export async function atLeast<Answer>(ms: number, work: () => Promise<Answer>): Promise<Answer> {
  const start = performance.now()
  try {
    return await work()
  } finally {
    const left = () => start + ms - performance.now()
    while (left() > 0) await new Promise((resolve) => setTimeout(resolve, Math.ceil(left())))
  }
}
