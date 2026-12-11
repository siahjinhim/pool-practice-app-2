/** What every Supabase call resolves to. */
type Answer<T> = { data: T; error: null } | { data: unknown; error: { message: string; code?: string } }

const PAGE = 1000

/** Wait for an answer, and turn a failure into words a member can use. */
export async function ask<T>(question: PromiseLike<Answer<T>>): Promise<T> {
  let answer: Answer<T>
  try {
    answer = await question
  } catch (cause) {
    throw new Error(OFFLINE, { cause })
  }
  if (answer.error === null) return answer.data as T
  const { message } = answer.error
  if (/failed to fetch|networkerror|load failed/i.test(message)) throw new Error(OFFLINE)
  if (/row-level security|permission denied/i.test(message)) throw new Error("You are not allowed to do that. Your membership may have ended.")
  throw new Error(`The club's server reported a problem: ${message}`)
}

const OFFLINE = "The club could not be reached. Check your internet connection and try again."

/** Supabase returns at most 1000 rows at a time, so keep asking until a short page arrives. */
export async function askAll(page: (from: number, to: number) => PromiseLike<Answer<unknown[]>>): Promise<unknown[]> {
  const rows: unknown[] = []
  for (;;) {
    const next = await ask(page(rows.length, rows.length + PAGE - 1))
    rows.push(...next)
    if (next.length < PAGE) return rows
  }
}
