/**
 * @file Payments Server Functions.
 * @description RPC server functions for processing and recording payments in the financial ledger.
 */

import { createServerFn } from '@tanstack/react-start'
import { landlordAuthMiddleware } from '#/middleware/auth'
import {
  cancelPaymentSchema,
  recordPaymentSchema,
  verifyPaymentSchema,
} from '#/schemas/payments'
import {
  cancelPayment,
  recordPayment,
  verifyPayment,
} from '#/lib/payments.server'

/**
 * Server function endpoint to record a cash or bank transfer payment against an invoice.
 *
 * @param data - The validated payment input payload (`invoiceId`, `amountNpr`, optional `method`, `bankRef`, `confirmedAt`).
 * @returns UUID string of the newly created payment ledger record.
 * @throws 401 Unauthorized if unauthenticated.
 * @throws 403 Forbidden if not registered as a landlord.
 * @throws Error if the invoice does not exist or does not belong to the landlord.
 * @throws Error if the payment amount is <= 0 or exceeds the invoice remaining balance.
 */
export const recordPaymentFn = createServerFn({ method: 'POST' })
  .middleware([landlordAuthMiddleware])
  .inputValidator(recordPaymentSchema)
  .handler(async ({ data, context }) => {
    const { db, landlordId } = context
    return await recordPayment(db, landlordId, data)
  })

/**
 * Server function endpoint to approve or reject a payment awaiting verification.
 *
 * @param data - The payment and the landlord's decision.
 * @returns The invoice's new status.
 * @throws 401 Unauthorized if unauthenticated.
 * @throws 403 Forbidden if not registered as a landlord.
 * @throws Error if the payment is not found, already decided, or exceeds the remaining balance.
 */
export const verifyPaymentFn = createServerFn({ method: 'POST' })
  .middleware([landlordAuthMiddleware])
  .inputValidator(verifyPaymentSchema)
  .handler(async ({ data, context }) => {
    const { db, landlordId } = context
    return await verifyPayment(
      db,
      landlordId,
      data.paymentId,
      data.decision,
      data.reason,
    )
  })

/**
 * Server function endpoint to cancel a confirmed cash or bank transfer payment.
 *
 * @param data - The payment to cancel.
 * @returns The invoice's new status.
 * @throws 401 Unauthorized if unauthenticated.
 * @throws 403 Forbidden if not registered as a landlord.
 * @throws Error if the payment is not found, already cancelled, or cannot be cancelled.
 */
export const cancelPaymentFn = createServerFn({ method: 'POST' })
  .middleware([landlordAuthMiddleware])
  .inputValidator(cancelPaymentSchema)
  .handler(async ({ data, context }) => {
    const { db, landlordId } = context
    return await cancelPayment(db, landlordId, data.paymentId)
  })
