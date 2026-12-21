/**
 * @file Cloudflare Worker entry point.
 * @description Serves the TanStack Start app and runs the daily billing job on the cron schedule
 * set in `wrangler.jsonc`.
 */

import startEntry from '@tanstack/react-start/server-entry'
import { getDB } from '#/db/index'
import { runDailyBilling } from '#/lib/billing.server'

export default {
  fetch: startEntry.fetch,

  // An error is left to propagate, so Cloudflare records the run as failed.
  async scheduled(_controller: unknown, env: CloudflareBindings) {
    const result = await runDailyBilling(getDB(env.DB))
    console.log('Daily billing finished', JSON.stringify(result))
  },
}
