/**
 * @file Landlord Settings Server Functions.
 * @description RPC server functions for the authenticated landlord's own settings.
 */

import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { landlords } from '#/db/schema'
import { landlordAuthMiddleware } from '#/middleware/auth'
import { bankDetailsSchema } from '#/schemas/landlords'

/** The bank account shown to the landlord's tenants. Fields are `null` until it is set. */
export const getBankDetailsFn = createServerFn({ method: 'GET' })
  .middleware([landlordAuthMiddleware])
  .handler(async ({ context }) => {
    const { db, landlordId } = context
    const [details] = await db
      .select({
        bankName: landlords.bankName,
        bankAccountName: landlords.bankAccountName,
        bankAccountNumber: landlords.bankAccountNumber,
      })
      .from(landlords)
      .where(eq(landlords.id, landlordId))
    return details
  })

/** Saves the bank account shown to tenants, or removes it when all fields are empty. */
export const updateBankDetailsFn = createServerFn({ method: 'POST' })
  .middleware([landlordAuthMiddleware])
  .inputValidator(bankDetailsSchema)
  .handler(async ({ data, context }) => {
    const { db, landlordId } = context
    await db
      .update(landlords)
      .set({
        bankName: data.bankName || null,
        bankAccountName: data.bankAccountName || null,
        bankAccountNumber: data.bankAccountNumber || null,
      })
      .where(eq(landlords.id, landlordId))
  })
