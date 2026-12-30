import 'server-only'
import { parseEnv } from './schema.ts'

export const serverEnv = parseEnv(process.env)
