/**
 * @file Server-Side Payment Operations and Ledger Processing.
 * @description Core business logic for recording and verifying payments, validating remaining balances,
 * and maintaining the append-only payment ledger.
 */

import type { Database, getDB } from '#/db/index'
import { payments, invoices } from '#/db/schema'
import { eq, and, sql } from 'drizzle-orm'
import { cancellationId } from './cancellations'
import { nprToPaisa, formatNpr } from './money'
import { getCurrentDateTimeInKathmandu } from './dates'
import { recalculateInvoiceStatus } from './invoices.server'

/**
 * Input payload for recording a payment the landlord has already received.
 */
export interface RecordPaymentInput {
  /** Target invoice UUID identifier */
  invoiceId: string
  /** Amount received in Nepalese Rupees (NPR) */
  amountNpr: number
  /** How the tenant paid; defaults to cash */
  method?: 'cash' | 'bank_transfer'
  /** Bank transfer reference number; ignored for cash */
  bankRef?: string | null
  /** Optional confirmation timestamp / date string formatted as YYYY-MM-DD or ISO-8601 */
  confirmedAt?: string | null
}

/**
 * Records an immutable cash or bank transfer entry into the payment ledger and updates the invoice status.
 *
 * @param db - The database client instance.
 * @param landlordId - UUID of the authenticated landlord recording the payment.
 * @param input - The validated payment input payload.
 * @returns The UUID of the newly inserted payment record.
 * @throws Error if the invoice does not exist or access is denied.
 * @throws Error if the payment amount is <= 0.
 * @throws Error if the payment amount exceeds the invoice's remaining unpaid balance.
 *
 * @remarks
 * Invariants:
 * - Append-Only Ledger: Payments are inserted as new rows and never modified/overwritten.
 * - Balance Protection: Payment amount cannot exceed the calculated remaining balance.
 * - Immediate Confirmation: The landlord has already received the money, so the payment is
 *   recorded with `status: 'confirmed'`.
 * - Deterministic Recalculation: Automatically triggers `recalculateInvoiceStatus` within the transaction.
 */
export async function recordPayment(
  db: Database,
  landlordId: string,
  input: RecordPaymentInput,
) {
  const runner = async (client: any) => {
    const q = client.query || db.query
    // Verify invoice exists and belongs to this landlord
    const invoice = await q.invoices.findFirst({
      where: and(
        eq(invoices.id, input.invoiceId),
        eq(invoices.landlordId, landlordId),
      ),
    })

    if (!invoice) {
      throw new Error(`Invoice not found or access denied`)
    }

    // Calculate current confirmed payments and remaining balance
    const existingPayments = await q.payments.findMany({
      where: and(
        eq(payments.invoiceId, invoice.id),
        eq(payments.status, 'confirmed'),
      ),
    })
    const currentPaid = existingPayments.reduce(
      (acc: number, p: { amount: number }) => acc + p.amount,
      0,
    )
    const remainingPaisa = Math.max(0, invoice.amount - currentPaid)
    const paymentAmountPaisa = nprToPaisa(input.amountNpr)

    if (paymentAmountPaisa <= 0) {
      throw new Error('Payment amount must be greater than 0')
    }
    if (paymentAmountPaisa > remainingPaisa) {
      throw new Error(
        `Payment amount exceeds remaining balance of ${formatNpr(remainingPaisa)}`,
      )
    }

    const paymentId = crypto.randomUUID()
    const nowStr = getCurrentDateTimeInKathmandu()

    const method = input.method ?? 'cash'

    // The landlord confirms receipt by recording it, so no verification step is needed
    await client.insert(payments).values({
      id: paymentId,
      landlordId,
      invoiceId: invoice.id,
      tenantId: invoice.tenantId,
      amount: paymentAmountPaisa,
      method,
      status: 'confirmed',
      bankRef: method === 'bank_transfer' ? input.bankRef || null : null,
      createdAt: nowStr,
      confirmedAt: input.confirmedAt || nowStr,
    })

    // Recalculate Invoice Status
    await recalculateInvoiceStatus(client, invoice.id)

    return paymentId
  }

  if (typeof (db as any).transaction === 'function') {
    try {
      return await (db as any).transaction(runner)
    } catch (err: any) {
      if (err?.message?.includes('begin')) {
        return await runner(db)
      }
      throw err
    }
  }

  return await runner(db)
}

/**
 * Approves or rejects a payment awaiting verification, then updates its invoice's status.
 *
 * @param db - D1-backed database client.
 * @param landlordId - UUID of the authenticated landlord.
 * @param paymentId - UUID of the payment.
 * @param decision - `'approve'` confirms the payment; `'reject'` leaves it out of the balance.
 * @param reason - Why it was rejected, shown to the tenant. Ignored when approving.
 * @returns The invoice's new status.
 * @throws Error if the payment does not exist or does not belong to `landlordId`.
 * @throws Error if the payment has already been approved or rejected.
 * @throws Error if approving would pay more than the invoice's remaining balance.
 *
 * @remarks
 * The checks are part of the update itself, so two approvals at the same moment cannot both
 * succeed or overpay the invoice.
 */
export async function verifyPayment(
  db: ReturnType<typeof getDB>,
  landlordId: string,
  paymentId: string,
  decision: 'approve' | 'reject',
  reason?: string,
): Promise<string> {
  const payment = await db.query.payments.findFirst({
    where: and(eq(payments.id, paymentId), eq(payments.landlordId, landlordId)),
  })
  if (!payment) {
    throw new Error('Payment not found or access denied')
  }

  const isPending = and(
    eq(payments.id, payment.id),
    eq(payments.status, 'pending_verification'),
  )
  const fitsBalance = sql`${payment.amount} <= (
    SELECT i.amount - COALESCE((
      SELECT SUM(p.amount) FROM payments p
      WHERE p.invoice_id = i.id AND p.status = 'confirmed'
    ), 0)
    FROM invoices i WHERE i.id = ${payment.invoiceId}
  )`

  const updated =
    decision === 'approve'
      ? await db
          .update(payments)
          .set({
            status: 'confirmed',
            confirmedAt: getCurrentDateTimeInKathmandu(),
          })
          .where(and(isPending, fitsBalance))
          .returning({ id: payments.id })
      : await db
          .update(payments)
          .set({ status: 'rejected', rejectionReason: reason || null })
          .where(isPending)
          .returning({ id: payments.id })

  if (updated.length === 0) {
    const current = await db.query.payments.findFirst({
      where: eq(payments.id, payment.id),
    })
    throw new Error(
      current?.status === 'pending_verification'
        ? 'This transfer is more than the invoice still owes. Check whether it was already recorded as a cash payment.'
        : 'This payment has already been approved or rejected.',
    )
  }

  return await recalculateInvoiceStatus(db, payment.invoiceId)
}

/**
 * Cancels a confirmed cash or bank transfer payment by adding an offsetting entry.
 *
 * @param db - D1-backed database client.
 * @param landlordId - UUID of the authenticated landlord.
 * @param paymentId - UUID of the payment to cancel.
 * @returns The invoice's new status.
 * @throws Error if the payment does not exist or does not belong to `landlordId`.
 * @throws Error if the payment is not a confirmed cash or bank transfer payment, or has already
 * been cancelled.
 *
 * @remarks
 * Wallet payments are excluded, because reversing one needs a refund from the gateway.
 */
export async function cancelPayment(
  db: ReturnType<typeof getDB>,
  landlordId: string,
  paymentId: string,
): Promise<string> {
  const payment = await db.query.payments.findFirst({
    where: and(eq(payments.id, paymentId), eq(payments.landlordId, landlordId)),
  })
  if (!payment) {
    throw new Error('Payment not found or access denied')
  }
  if (
    payment.status !== 'confirmed' ||
    payment.amount <= 0 ||
    !['cash', 'bank_transfer'].includes(payment.method)
  ) {
    throw new Error(
      'Only confirmed cash and bank transfer payments can be cancelled.',
    )
  }

  const now = getCurrentDateTimeInKathmandu()
  const inserted = await db
    .insert(payments)
    .values({
      id: cancellationId(payment.id),
      landlordId,
      invoiceId: payment.invoiceId,
      tenantId: payment.tenantId,
      amount: -payment.amount,
      method: payment.method,
      status: 'confirmed',
      bankRef: payment.bankRef,
      createdAt: now,
      confirmedAt: now,
    })
    .onConflictDoNothing({ target: payments.id })
    .returning({ id: payments.id })
  if (inserted.length === 0) {
    throw new Error('This payment has already been cancelled.')
  }

  return await recalculateInvoiceStatus(db, payment.invoiceId)
}
