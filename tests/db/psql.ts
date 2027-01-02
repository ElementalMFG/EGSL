import { spawn } from 'node:child_process'

/** The database container of the local stack (`project_id` in supabase/config.jsonc), so never another one. */
const CONTAINER = 'supabase_db_eg-platform'

export type Connection = {
  /** Runs one statement and returns its rows, columns joined with "|". An error has the SQLSTATE as message. */
  query(sql: string): Promise<string[]>
  close(): Promise<void>
}

/**
 * A connection of its own, as the owner of the tables or as the role of the sign-in service. Statements wait
 * for each other, connections do not.
 */
export function connect(role: 'postgres' | 'supabase_auth_admin' = 'postgres'): Connection {
  const psql = spawn(
    'docker',
    // The address within the container: there the local stack asks no role for a password.
    ['exec', '-i', CONTAINER, 'psql', '-XqAtw', '-h', '127.0.0.1', '-U', role, '-d', 'postgres'],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  )
  const closed = new Promise<void>((resolve) => psql.on('close', () => resolve()))
  const waiting: { resolve: (rows: string[]) => void; reject: (reason: Error) => void }[] = []
  let output = ''
  let errors = ''

  psql.stdout.setEncoding('utf8').on('data', (chunk: string) => {
    output += chunk
    for (let end; (end = /^::end (\S+) (\S+)\n/m.exec(output));) {
      const rows = output.slice(0, end.index).split('\n').slice(0, -1)
      output = output.slice(end.index + end[0].length)
      const caller = waiting.shift()
      if (end[1] === 'true') caller?.reject(new Error(end[2]))
      else caller?.resolve(rows)
    }
  })
  psql.stderr.setEncoding('utf8').on('data', (chunk: string) => (errors += chunk))
  // No container, or the connection broke: whoever waits hears why.
  const fail = (reason: string) => {
    for (const caller of waiting.splice(0)) caller.reject(new Error(reason))
  }
  psql.on('error', (reason) => fail(reason.message))
  psql.on('close', () => fail(`The connection to the local database ended. ${errors}`))
  psql.stdin.on('error', () => {})

  return {
    query: (sql) =>
      new Promise((resolve, reject) => {
        if (psql.exitCode !== null) return reject(new Error(`No connection to the local database. ${errors}`))
        waiting.push({ resolve, reject })
        // psql sets both variables after every statement.
        psql.stdin.write(`${sql.trim().replace(/;$/, '')};\n\\echo ::end :ERROR :SQLSTATE\n`)
      }),
    close: async () => {
      psql.stdin.end('\\q\n')
      await closed
    },
  }
}
