/**
 * @file Account Rate Limit.
 * @description Slows down automated sign-ups and password reset requests using Cloudflare's rate limiting binding.
 */

/**
 * Groups an IP address into the network that is limited as one visitor.
 *
 * @remarks
 * One IPv6 connection usually owns a whole /64 range, so its addresses share a limit.
 */
export function getNetworkKey(ip: string): string {
  if (!ip.includes(':')) return ip
  const groups = ip.split('::')[0].split(':').filter(Boolean)
  while (groups.length < 4) groups.push('0')
  return groups.slice(0, 4).join(':')
}

/**
 * Counts an attempt against the visitor's network. Each action has its own allowance.
 *
 * @param env - Cloudflare environment holding the `ACCOUNT_LIMITER` binding set in `wrangler.jsonc`.
 * @param headers - Request headers. Cloudflare sets `cf-connecting-ip`, so visitors cannot fake it.
 * @throws Error if the network has made too many attempts in the last minute.
 */
export async function assertNetworkAllowed(
  env: Pick<CloudflareBindings, 'ACCOUNT_LIMITER'>,
  headers: Headers,
  action: 'signup' | 'reset',
) {
  const ip = headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.ACCOUNT_LIMITER.limit({
    key: `${action}:${getNetworkKey(ip)}`,
  })
  if (!success) {
    throw new Error('Too many attempts. Wait a minute and try again.')
  }
}
