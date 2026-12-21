import { describe, expect, it, vi } from 'vitest'
import { assertNetworkAllowed, getNetworkKey } from '#/lib/rate-limit.server'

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

describe('assertNetworkAllowed', () => {
  const headers = new Headers({ 'cf-connecting-ip': '203.0.113.7' })

  it('counts the attempt against the visitor network', async () => {
    const limit = vi.fn().mockResolvedValue({ success: true })
    await assertNetworkAllowed(
      { ACCOUNT_LIMITER: { limit } },
      headers,
      'signup',
    )
    expect(limit).toHaveBeenCalledWith({ key: 'signup:203.0.113.7' })
  })

  it('refuses when the limit is reached', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false })
    await expect(
      assertNetworkAllowed({ ACCOUNT_LIMITER: { limit } }, headers, 'signup'),
    ).rejects.toThrow('Too many attempts')
  })
})
