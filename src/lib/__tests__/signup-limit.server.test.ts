import { describe, expect, it, vi } from 'vitest'
import { assertSignupAllowed, getNetworkKey } from '#/lib/signup-limit.server'

describe('getNetworkKey', () => {
  it('keeps IPv4 addresses separate', () => {
    expect(getNetworkKey('203.0.113.7')).toBe('203.0.113.7')
  })

  it('groups IPv6 addresses by their /64 range', () => {
    expect(getNetworkKey('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2')
    expect(getNetworkKey('2001:db8:1:2:bbbb:0:0:9')).toBe('2001:db8:1:2')
    expect(getNetworkKey('2001:db8::1')).toBe('2001:db8:0:0')
    expect(getNetworkKey('::1')).toBe('0:0:0:0')
  })
})

describe('assertSignupAllowed', () => {
  const headers = new Headers({ 'cf-connecting-ip': '203.0.113.7' })

  it('counts the attempt against the visitor network', async () => {
    const limit = vi.fn().mockResolvedValue({ success: true })
    await assertSignupAllowed({ SIGNUP_LIMITER: { limit } }, headers)
    expect(limit).toHaveBeenCalledWith({ key: '203.0.113.7' })
  })

  it('refuses when the limit is reached', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false })
    await expect(
      assertSignupAllowed({ SIGNUP_LIMITER: { limit } }, headers),
    ).rejects.toThrow('Too many sign-up attempts')
  })
})
