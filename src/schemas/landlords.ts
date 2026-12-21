/**
 * @file Landlord Validation Schemas.
 * @description Zod validation schemas for a landlord's own settings.
 */

import { z } from 'zod'

const bankField = z.string().trim().max(100)

/**
 * Validation schema for the bank account tenants pay into.
 *
 * @remarks
 * All fields are filled in, or all are empty to stop showing an account to tenants.
 */
export const bankDetailsSchema = z
  .object({
    /** Name of the bank, with branch if needed */
    bankName: bankField,
    /** Name the account is held in */
    bankAccountName: bankField,
    /** Account number; text because it can start with zeros */
    bankAccountNumber: bankField,
  })
  .refine(
    (data) => {
      const filled = Object.values(data).filter(Boolean).length
      return filled === 0 || filled === 3
    },
    { message: 'Fill in all three fields, or leave them all empty.' },
  )
