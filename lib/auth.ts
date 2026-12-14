import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

export const SESSION_COOKIE = 'silk_session'
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export type SessionUser = {
  id: string
  identifier: string
  full_name: string
  role: 'student' | 'organization' | 'admin'
  exp: number
}

function getSecret() {
  // ponytail: falls back to SUPABASE_SECRET_KEY; set dedicated SESSION_SECRET in prod
  const secret = process.env.SESSION_SECRET ?? process.env.SUPABASE_SECRET_KEY
  if (!secret) throw new Error('Missing SESSION_SECRET or SUPABASE_SECRET_KEY')
  return secret
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const expected = Buffer.from(hash, 'hex')
  const actual = scryptSync(password, salt, 64)
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

export function signSession(user: Omit<SessionUser, 'exp'>, secret = getSecret()): string {
  const payload = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url')
  const sig = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export function verifySession(token: string, secret = getSecret()): SessionUser | null {
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const expected = createHmac('sha256', secret).update(payload).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionUser
  if (!data.exp || data.exp < Date.now()) return null
  return data
}

export async function createSession(user: Omit<SessionUser, 'exp'>) {
  const { cookies } = await import('next/headers')
  const store = await cookies()
  store.set(SESSION_COOKIE, signSession(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  })
}

export async function getSession(): Promise<SessionUser | null> {
  const { connection } = await import('next/server')
  await connection()

  const { cookies } = await import('next/headers')
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  return token ? verifySession(token) : null
}

export async function clearSession() {
  const { cookies } = await import('next/headers')
  ;(await cookies()).delete(SESSION_COOKIE)
}
