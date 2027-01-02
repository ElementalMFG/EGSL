import 'server-only'
import { cookies } from 'next/headers'

/** The sign-in page, saying that the browser blocks cookies. */
export const BLOCKED = '/login?cookies=blocked'

/** A first visit, or a browser that blocks cookies. After we have sent the first ones, it is the second. */
export const sendsNoCookies = async (): Promise<boolean> => (await cookies()).getAll().length === 0
