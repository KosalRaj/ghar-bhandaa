/**
 * @file Tenant Portal Server Functions.
 * @description RPC server functions for accepting an invite and viewing one's own invoices.
 */

import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { user } from '#/db/schema'
import {
  acceptTenantInvite,
  findTenantInvite,
  getPortalInvoice,
  getPortalOverview,
  getTenantIds,
  submitTransfer,
} from '#/lib/tenant-portal.server'
import { getRequestAuth } from '#/lib/request-auth.server'
import { tenantAuthMiddleware } from '#/middleware/auth'
import { submitTransferSchema } from '#/schemas/payments'

const tokenSchema = z.string().min(1).max(200)

/**
 * Describes an invite for its landing page.
 *
 * @returns The invite, whether its email already has a login, and who is signed in; or `null`
 * if the link is invalid or expired.
 */
export const getInviteFn = createServerFn({ method: 'POST' })
  .inputValidator(z.object({ token: tokenSchema }))
  .handler(async ({ data, context }) => {
    const { db, sessionRes } = await getRequestAuth(context)
    const invite = await findTenantInvite(db, data.token)
    if (!invite) return null

    const email = invite.email.toLowerCase()
    const account = await db.query.user.findFirst({
      where: eq(user.email, email),
    })
    return {
      tenantName: invite.tenantName,
      landlordName: invite.landlordName,
      email,
      hasAccount: Boolean(account),
      signedInAs: sessionRes?.user.email ?? null,
    }
  })

/**
 * Accepts an invite as the signed-in user, or creates a login when `password` is given.
 *
 * @returns `confirmEmail` is true for a new login, which must confirm its email before signing in.
 * @throws Error if the invite is invalid, or the signed-in email is not the invited one.
 */
export const acceptInviteFn = createServerFn({ method: 'POST' })
  .inputValidator(
    z.object({
      token: tokenSchema,
      password: z
        .string()
        .min(8, 'Password must be at least 8 characters')
        .max(128)
        .optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const { auth, db, sessionRes } = await getRequestAuth(context)
    const invite = await findTenantInvite(db, data.token)
    if (!invite) {
      throw new Error('This invite link has expired or was already used.')
    }
    const email = invite.email.toLowerCase()

    let userId: string
    if (sessionRes) {
      if (sessionRes.user.email.toLowerCase() !== email) {
        throw new Error(`Sign out first. This invite is for ${email}.`)
      }
      userId = sessionRes.user.id
    } else if (data.password) {
      // Better Auth returns a made-up user for an email that already has an account.
      const account = await db.query.user.findFirst({
        where: eq(user.email, email),
      })
      if (account) {
        throw new Error('This email already has a login. Reload to sign in.')
      }
      const signUp = await auth.api.signUpEmail({
        body: { email, password: data.password, name: invite.tenantName },
      })
      userId = signUp.user.id
    } else {
      throw new Error('Sign in or choose a password first.')
    }

    await acceptTenantInvite(db, data.token, userId)
    return { success: true, confirmEmail: !sessionRes }
  })

/** Whether the current request may open the tenant portal. Used by the route guard. */
export const checkTenantAuth = createServerFn({ method: 'GET' }).handler(
  async ({ context }) => {
    const { db, sessionRes } = await getRequestAuth(context)
    if (!sessionRes) {
      return { authenticated: false, reason: 'unauthenticated' } as const
    }
    const tenantIds = await getTenantIds(db, sessionRes.user.id)
    if (tenantIds.length === 0) {
      return { authenticated: false, reason: 'not_tenant' } as const
    }
    const { name, email } = sessionRes.user
    return { authenticated: true, user: { name, email } } as const
  },
)

/** The signed-in tenant's invoices and payments. */
export const getPortalOverviewFn = createServerFn({ method: 'GET' })
  .middleware([tenantAuthMiddleware])
  .handler(({ context }) => getPortalOverview(context.db, context.tenantIds))

/** One of the signed-in tenant's invoices. */
export const getPortalInvoiceFn = createServerFn({ method: 'GET' })
  .middleware([tenantAuthMiddleware])
  .inputValidator(z.object({ id: z.string().min(1) }))
  .handler(({ data, context }) =>
    getPortalInvoice(context.db, context.tenantIds, data.id),
  )

/** Reports a bank transfer for the landlord to verify. */
export const submitTransferFn = createServerFn({ method: 'POST' })
  .middleware([tenantAuthMiddleware])
  .inputValidator(submitTransferSchema)
  .handler(({ data, context }) =>
    submitTransfer(context.db, context.tenantIds, data),
  )
