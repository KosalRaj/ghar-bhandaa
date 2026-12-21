/**
 * @file Payment Validation Schemas.
 * @description Zod validation schemas for recording and verifying payments against invoices.
 */

import { z } from 'zod'

/**
 * Validation schema for recording a payment the landlord has already received.
 *
 * @remarks
 * Invariants:
 * - `invoiceId`: Non-empty UUID string.
 * - `amountNpr`: Must be positive and restricted to at most 2 decimal places.
 * - `method`: `'cash'` (default) or `'bank_transfer'`.
 * - `bankRef`: Optional reference number, only for bank transfers.
 * - `confirmedAt`: Optional date string formatted as `YYYY-MM-DD` or full ISO-8601 timestamp.
 */
export const recordPaymentSchema = z.object({
  /** Target invoice UUID identifier */
  invoiceId: z.string().min(1, 'Invoice is required'),
  /** Amount received in Nepalese Rupees (NPR) */
  amountNpr: z
    .number()
    .positive('Payment amount must be positive')
    .multipleOf(0.01, 'Payment amount cannot have more than 2 decimal places'),
  /** How the tenant paid */
  method: z.enum(['cash', 'bank_transfer']).default('cash'),
  /** Reference number from the bank transfer */
  bankRef: z
    .string()
    .trim()
    .max(100, 'Reference number cannot exceed 100 characters')
    .optional(),
  /** Optional payment collection date/time */
  confirmedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Confirmed date must be in YYYY-MM-DD format')
    .or(z.string().datetime())
    .optional()
    .nullable(),
})

/** Validation schema for approving or rejecting a payment awaiting verification. */
export const verifyPaymentSchema = z.object({
  /** UUID of the payment being verified */
  paymentId: z.string().min(1, 'Payment is required'),
  /** Outcome of the landlord's check */
  decision: z.enum(['approve', 'reject']),
  /** Why it was rejected, shown to the tenant */
  reason: z
    .string()
    .trim()
    .max(200, 'Reason cannot exceed 200 characters')
    .optional(),
})

/** Validation schema for cancelling a recorded payment. */
export const cancelPaymentSchema = z.object({
  /** UUID of the payment to cancel */
  paymentId: z.string().min(1, 'Payment is required'),
})

/** Validation schema for a tenant reporting a bank transfer they have made. */
export const submitTransferSchema = z.object({
  /** UUID of the invoice the transfer pays */
  invoiceId: z.string().min(1, 'Invoice is required'),
  /** Amount sent in Nepalese Rupees (NPR) */
  amountNpr: recordPaymentSchema.shape.amountNpr,
  /** Reference number from the bank, which the landlord checks against their statement */
  bankRef: z
    .string()
    .trim()
    .min(1, 'Reference number is required')
    .max(100, 'Reference number cannot exceed 100 characters'),
})
