/**
 * @file Landlord and Tenant Authentication Middleware.
 * @description TanStack Start server function middleware enforcing session authentication
 * and multi-tenant landlord authorization.
 */

import { createMiddleware } from '@tanstack/react-start'
import { getRequestAuth } from '#/lib/request-auth.server'
import { landlords } from '#/db/schema'
import { getTenantIds } from '#/lib/tenant-portal.server'
import { eq } from 'drizzle-orm'

/**
 * Server middleware that verifies the user's active session and confirms their registration
 * in the `landlords` table.
 *
 * @throws `Response` with status `401 Unauthorized` if the session token is missing or invalid.
 * @throws `Response` with status `403 Forbidden` if the user is authenticated but not registered as a landlord.
 * @throws `Error` if the Cloudflare D1 `DB` binding is missing from the request context.
 *
 * @remarks
 * Downstream context injections:
 * - `env`: Resolved Cloudflare Worker environment object.
 * - `db`: Initialized Drizzle ORM database instance.
 * - `user`: Authenticated user entity from Better Auth.
 * - `session`: Active session entity from Better Auth.
 * - `landlordId`: Verified landlord primary key UUID (used for multi-tenant data isolation).
 *
 * @example
 * ```ts
 * export const myServerFn = createServerFn({ method: 'GET' })
 *   .middleware([landlordAuthMiddleware])
 *   .handler(async ({ context }) => {
 *     const { db, landlordId } = context
 *     return await db.query.properties.findMany({ where: eq(properties.landlordId, landlordId) })
 *   })
 * ```
 */
export const landlordAuthMiddleware = createMiddleware({
  type: 'function',
}).server(async ({ next, context }) => {
  const { env, db, sessionRes } = await getRequestAuth(context)
  if (!sessionRes) {
    throw new Response('Unauthorized', { status: 401 })
  }

  // Verify the user exists in the landlords table
  const landlord = await db.query.landlords.findFirst({
    where: eq(landlords.id, sessionRes.user.id),
  })

  if (!landlord) {
    throw new Response('Forbidden: User is not registered as a landlord', {
      status: 403,
    })
  }

  return next({
    context: {
      env,
      db,
      user: sessionRes.user,
      session: sessionRes.session,
      landlordId: landlord.id,
    },
  })
})

/**
 * Server middleware for the tenant portal.
 *
 * @throws `Response` with status `401 Unauthorized` if nobody is signed in.
 * @throws `Response` with status `403 Forbidden` if the user has not accepted a tenant invite.
 *
 * @remarks
 * Injects `db` and `tenantIds`. Every portal query must filter by `tenantIds`.
 */
export const tenantAuthMiddleware = createMiddleware({
  type: 'function',
}).server(async ({ next, context }) => {
  const { db, sessionRes } = await getRequestAuth(context)
  if (!sessionRes) {
    throw new Response('Unauthorized', { status: 401 })
  }

  const tenantIds = await getTenantIds(db, sessionRes.user.id)
  if (tenantIds.length === 0) {
    throw new Response('Forbidden: User has no tenant portal access', {
      status: 403,
    })
  }

  return next({ context: { db, tenantIds } })
})
