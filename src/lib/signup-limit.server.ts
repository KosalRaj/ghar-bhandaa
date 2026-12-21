/**
 * @file Sign-up Rate Limit.
 * @description Slows down automated account creation using Cloudflare's rate limiting binding.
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
 * Counts a sign-up attempt against the visitor's network.
 *
 * @param env - Cloudflare environment holding the `SIGNUP_LIMITER` binding set in `wrangler.jsonc`.
 * @param headers - Request headers. Cloudflare sets `cf-connecting-ip`, so visitors cannot fake it.
 * @throws Error if the network has made too many attempts in the last minute.
 */
export async function assertSignupAllowed(
  env: Pick<CloudflareBindings, 'SIGNUP_LIMITER'>,
  headers: Headers,
) {
  const ip = headers.get('cf-connecting-ip') ?? 'unknown'
  const { success } = await env.SIGNUP_LIMITER.limit({ key: getNetworkKey(ip) })
  if (!success) {
    throw new Error('Too many sign-up attempts. Wait a minute and try again.')
  }
}
