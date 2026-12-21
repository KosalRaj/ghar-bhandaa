/**
 * @file Landlord Authentication Server Functions.
 * @description RPC server functions handling landlord registration and session state verification.
 */

import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { getAuth } from '#/lib/auth'
import { getDB } from '#/db/index'
import { landlords, user } from '#/db/schema'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { env as cfEnv } from 'cloudflare:workers'
import { getCurrentDateTimeInKathmandu } from '#/lib/dates'
import { assertNetworkAllowed } from '#/lib/rate-limit.server'

/**
 * Registers a new landlord account.
 *
 * @remarks
 * Execution workflow:
 * 1. Creates a Better Auth user account via `signUpEmail`, which emails a confirmation link.
 * 2. Inserts a corresponding row in the `landlords` table within a transactional boundary.
 * 3. Invariant: `landlords.id` matches `user.id` 1:1.
 *
 * If the email already has an account, nothing is created and its owner is emailed instead. The
 * response is the same, so sign-up does not reveal who has an account.
 *
 * @param data.name - Full name of the landlord.
 * @param data.email - Valid unique email address.
 * @param data.password - Password (8 to 128 characters).
 * @param data.phone - Optional contact phone number.
 * @returns An object `{ success: true }` upon successful registration.
 * @throws Error if the visitor's network signs up too often, or database insertion fails.
 */
export const registerLandlord = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      name: z.string().min(1, 'Name is required'),
      email: z.string().email('Invalid email address'),
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128, 'Password must be at most 128 characters'),
      phone: z.string().optional().nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    const env =
      (context as any).cloudflare?.env || (context as any).env || cfEnv
    await assertNetworkAllowed(env, getRequestHeaders(), 'signup')

    const auth = getAuth(env)
    const db = getDB(env.DB)

    const signUpRes = await auth.api.signUpEmail({
      body: {
        email: data.email,
        password: data.password,
        name: data.name,
      },
    })

    // For an email that already has an account, Better Auth returns a made-up user.
    const created = await db.query.user.findFirst({
      where: eq(user.id, signUpRes.user.id),
    })
    if (!created) return { success: true }

    try {
      await db.insert(landlords).values({
        id: signUpRes.user.id,
        email: signUpRes.user.email,
        name: signUpRes.user.name,
        phone: data.phone || null,
        createdAt: getCurrentDateTimeInKathmandu(),
      })
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to initialize landlord profile')
    }

    return { success: true }
  })

/**
 * Emails a link to choose a new password, if the address has an account.
 *
 * @returns `{ success: true }` whether or not the account exists.
 * @throws Error if the visitor's network asks too often.
 */
export const requestPasswordReset = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({ email: z.string().email('Invalid email address') }),
  )
  .handler(async ({ data, context }) => {
    const env =
      (context as any).cloudflare?.env || (context as any).env || cfEnv
    await assertNetworkAllowed(env, getRequestHeaders(), 'reset')
    await getAuth(env).api.requestPasswordReset({ body: { email: data.email } })
    return { success: true }
  })

/**
 * Checks the authentication and landlord registration status of the current request.
 *
 * @remarks
 * Used in route guards (e.g. `_authed.tsx` `beforeLoad`) to verify whether the incoming user
 * has an active session and is recognized as a landlord.
 *
 * @returns Status object:
 * - `{ authenticated: true, user, landlord }` if authenticated and registered.
 * - `{ authenticated: false, reason: 'unauthenticated' | 'not_landlord' | 'database_missing' }` otherwise.
 */
export const checkLandlordAuth = createServerFn({ method: 'GET' }).handler(
  async ({ context }) => {
    const env =
      (context as any).cloudflare?.env || (context as any).env || cfEnv
    if (!env || !env.DB) {
      return { authenticated: false, reason: 'database_missing' }
    }

    const headers = getRequestHeaders()
    const auth = getAuth(env)
    const sessionRes = await auth.api.getSession({
      headers,
    })

    if (!sessionRes) {
      return { authenticated: false, reason: 'unauthenticated' }
    }

    const db = getDB(env.DB)
    const landlord = await db.query.landlords.findFirst({
      where: eq(landlords.id, sessionRes.user.id),
    })

    if (!landlord) {
      return { authenticated: false, reason: 'not_landlord' }
    }

    return {
      authenticated: true,
      user: sessionRes.user,
      landlord: {
        id: landlord.id,
        name: landlord.name,
        email: landlord.email,
      },
    }
  },
)
