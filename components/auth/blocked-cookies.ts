import 'server-only'
import { cookies } from 'next/headers'

/** The sign-in page, saying that the browser blocks cookies. */
export const BLOCKED = '/login?cookies=blocked'

/** After an email was asked for, every browser that keeps cookies brings back at least one. */
export const sendsNoCookies = async (): Promise<boolean> => (await cookies()).getAll().length === 0
