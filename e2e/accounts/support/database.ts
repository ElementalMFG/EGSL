import { connect, type Connection } from '../../../tests/db/psql.ts'

/** One connection for the whole run, because opening one takes a second or more. It ends with the test worker. */
let connection: Connection | undefined

/**
 * Runs one statement as the owner of the tables and returns the rows, columns joined with "|". Only for what no
 * key may do: moving the times of a session, reading the audit log, and clearing up.
 */
export function sql(statement: string): Promise<string[]> {
  connection ??= connect()
  return connection.query(statement)
}

/** A list of ids for SQL. They are our own, and still nothing but ids gets in. */
export const idList = (ids: Iterable<string>) =>
  Array.from(ids, (id) => {
    if (!/^[\da-f-]{36}$/.test(id)) throw new Error('not an id')
    return `'${id}'`
  }).join(', ')
