import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { eq } from 'drizzle-orm'
import { getPlatformProxy } from 'wrangler'
import { getDB } from '#/db/index'
import { user } from '#/db/schema'
import { getAuth } from '../auth'
import { sendAccountEmail } from '../email.server'

vi.mock('cloudflare:workers', () => ({ env: {}, waitUntil: () => {} }))
vi.mock('@tanstack/react-start/server', () => ({
  getRequestUrl: () => new URL('https://rent.test/signup'),
}))
vi.mock('../email.server', () => ({
  sendAccountEmail: vi.fn().mockResolvedValue(undefined),
}))

let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>
let auth: ReturnType<typeof getAuth>
let db: ReturnType<typeof getDB>

beforeAll(async () => {
  vi.stubEnv('BETTER_AUTH_SECRET', 'only-for-tests-'.repeat(4))
  vi.stubEnv('BETTER_AUTH_URL', 'https://rent.test')
  proxy = await getPlatformProxy({ persist: false, remoteBindings: false })
  const files = readdirSync('drizzle').filter((f) => f.endsWith('.sql'))
  for (const file of files.sort()) {
    const sql = readFileSync(`drizzle/${file}`, 'utf8')
    for (const statement of sql.split('--> statement-breakpoint')) {
      await proxy.env.DB.prepare(statement).run()
    }
  }
  db = getDB(proxy.env.DB)
  auth = getAuth(proxy.env)
})

beforeEach(() => vi.mocked(sendAccountEmail).mockClear())

afterAll(async () => {
  vi.unstubAllEnvs()
  await proxy.dispose()
})

const signUp = (email: string, password: string) =>
  auth.api.signUpEmail({ body: { email, password, name: 'Test' } })
const signIn = (email: string, password: string) =>
  auth.api.signInEmail({ body: { email, password } })
const sent = () =>
  vi.mocked(sendAccountEmail).mock.calls.map(([, kind, to, link]) => ({
    kind,
    to,
    link: new URL(link),
  }))
const post = (path: string, body: object) =>
  auth.handler(
    new Request(`https://rent.test/api/auth${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://rent.test',
      },
      body: JSON.stringify(body),
    }),
  )

it('requires the email to be confirmed before signing in', async () => {
  const { token } = await signUp('new@example.com', 'password123')
  expect(token).toBeNull()
  await expect(signIn('new@example.com', 'password123')).rejects.toThrow(
    'Email not verified',
  )
  // One link from signing up, and another from trying to sign in.
  expect(sent().map((mail) => mail.kind)).toEqual(['confirm', 'confirm'])

  const response = await auth.handler(new Request(sent()[0].link))
  expect(response.status).toBe(302)
  expect(response.headers.get('location')).toBe('/login?notice=confirmed')
  expect(response.headers.get('set-cookie')).toBeNull()

  const session = await signIn('new@example.com', 'password123')
  expect(session.token).toBeTruthy()
})

it('returns to sign-in with an error when a confirmation link is wrong', async () => {
  const response = await auth.handler(
    new Request(
      'https://rent.test/api/auth/verify-email?token=wrong&callbackURL=%2Flogin%3Fnotice%3Dconfirmed',
    ),
  )
  expect(response.headers.get('location')).toMatch(/^\/login\?.*error=/)
})

it('does not sign up an email twice, and tells its owner', async () => {
  const first = await signUp('twice@example.com', 'password123')
  vi.mocked(sendAccountEmail).mockClear()
  const second = await signUp('Twice@example.com', 'other-password')
  expect(
    await db.query.user.findFirst({ where: eq(user.id, second.user.id) }),
  ).toBeUndefined()
  expect(second.user.id).not.toBe(first.user.id)
  expect(sent()).toMatchObject([{ kind: 'existing', to: 'twice@example.com' }])
})

it('lets the owner of an address take over an account made by someone else', async () => {
  await signUp('owner@example.com', 'attacker-password')
  await auth.handler(new Request(sent()[0].link))
  const attacker = await signIn('owner@example.com', 'attacker-password')
  vi.mocked(sendAccountEmail).mockClear()

  await auth.api.requestPasswordReset({ body: { email: 'Owner@example.com' } })
  const [{ kind, to, link }] = sent()
  expect({ kind, to }).toEqual({ kind: 'reset', to: 'owner@example.com' })
  const reset = { token: link.searchParams.get('token')! }
  await post('/reset-password', { ...reset, newPassword: 'owner-password' })

  await expect(
    signIn('owner@example.com', 'attacker-password'),
  ).rejects.toThrow('Invalid email or password')
  expect(
    (await signIn('owner@example.com', 'owner-password')).token,
  ).toBeTruthy()
  const sessions = await db.query.session.findMany()
  expect(sessions.map((s) => s.token)).not.toContain(attacker.token)

  const reused = await post('/reset-password', {
    ...reset,
    newPassword: 'another-password',
  })
  expect(reused.status).toBe(400)
})

it('confirms the address when its password is reset', async () => {
  await signUp('reset@example.com', 'password123')
  await auth.api.requestPasswordReset({ body: { email: 'reset@example.com' } })
  const token = sent()[1].link.searchParams.get('token')
  await post('/reset-password', { token, newPassword: 'new-password' })
  expect((await signIn('reset@example.com', 'new-password')).token).toBeTruthy()
})

it('sends nothing for an unknown address', async () => {
  const res = await auth.api.requestPasswordReset({
    body: { email: 'nobody@example.com' },
  })
  expect(res.status).toBe(true)
  expect(sendAccountEmail).not.toHaveBeenCalled()
})

it('turns off the public endpoints that would skip the rate limits', async () => {
  const body = { email: 'x@example.com', password: 'password123', name: 'x' }
  for (const path of [
    '/sign-up/email',
    '/request-password-reset',
    '/send-verification-email',
  ]) {
    expect((await post(path, body)).status).toBe(404)
  }
})

it('records the address Cloudflare reports, not one the visitor sent', async () => {
  await signUp('ip@example.com', 'password123')
  await auth.handler(new Request(sent()[0].link))
  await auth.api.signInEmail({
    body: { email: 'ip@example.com', password: 'password123' },
    headers: {
      'x-forwarded-for': '198.51.100.9',
      'cf-connecting-ip': '203.0.113.7',
    },
  })
  const sessions = await db.query.session.findMany()
  expect(sessions.map((s) => s.ipAddress)).toContain('203.0.113.7')
  expect(sessions.map((s) => s.ipAddress)).not.toContain('198.51.100.9')
})
