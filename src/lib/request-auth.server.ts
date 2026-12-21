/**
 * @file Request Session Lookup.
 * @description Shared by the authentication middleware and the invite server functions.
 */

import { getRequestHeaders } from '@tanstack/react-start/server'
import { env as cfEnv } from 'cloudflare:workers'
import { getDB } from '#/db/index'
import { getAuth } from '#/lib/auth'

/**
 * Resolves the environment, database, and session of the current request.
 *
 * @param context - The server function's context.
 * @returns `sessionRes` is `null` when nobody is signed in.
 * @throws `Error` if the Cloudflare D1 `DB` binding is missing from the request context.
 */
export async function getRequestAuth(context: unknown) {
  const env =
    (context as any)?.cloudflare?.env || (context as any)?.env || cfEnv

  if (!env || !env.DB) {
    throw new Error('Database binding DB is missing from environment context')
  }

  const auth = getAuth(env)
  const sessionRes = await auth.api.getSession({ headers: getRequestHeaders() })
  return { env, auth, db: getDB(env.DB), sessionRes }
}
