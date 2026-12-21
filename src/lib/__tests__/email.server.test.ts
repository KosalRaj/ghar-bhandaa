import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sendAccountEmail } from '../email.server'

const limit = vi.fn()
const fetchMock = vi.fn()
const env = {
  EMAIL_LIMITER: { limit },
  EMAIL_FROM: 'Ghar Bhandaa <no-reply@rent.test>',
  RESEND_API_KEY: 'test-key',
} as unknown as CloudflareBindings
const link = 'https://rent.test/x?a=1&b=2'

beforeEach(() => {
  limit.mockReset().mockResolvedValue({ success: true })
  fetchMock.mockReset().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('sends the link through Resend', async () => {
  await sendAccountEmail(env, 'reset', 'ram@example.com', link)
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.resend.com/emails')
  expect(init.headers.Authorization).toBe('Bearer test-key')
  const body = JSON.parse(init.body)
  expect(body.to).toEqual(['ram@example.com'])
  expect(body.text).toContain(link)
  expect(body.html).toContain('href="https://rent.test/x?a=1&amp;b=2"')
  expect(limit).toHaveBeenCalledWith({ key: 'reset:ram@example.com' })
})

it('skips repeated emails to one address', async () => {
  limit.mockResolvedValue({ success: false })
  await sendAccountEmail(env, 'reset', 'ram@example.com', link)
  expect(fetchMock).not.toHaveBeenCalled()
})

it('reports an email that Resend refuses', async () => {
  fetchMock.mockResolvedValue(new Response('domain', { status: 403 }))
  await expect(
    sendAccountEmail(env, 'reset', 'ram@example.com', link),
  ).rejects.toThrow('403')
})

it('without a key, prints the link locally but never on a live site', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {})
  const local = { ...env, RESEND_API_KEY: undefined }
  const localLink = 'http://localhost:3000/reset-password?token=t'
  await sendAccountEmail(local, 'reset', 'ram@example.com', localLink)
  expect(log.mock.calls[0][0]).toContain(localLink)

  await expect(
    sendAccountEmail(local, 'reset', 'ram@example.com', link),
  ).rejects.toThrow('RESEND_API_KEY is not set')
  expect(log).toHaveBeenCalledTimes(1)
  expect(fetchMock).not.toHaveBeenCalled()
})
