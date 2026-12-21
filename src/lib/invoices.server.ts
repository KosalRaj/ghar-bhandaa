/**
 * @file Server-Side Invoice Operations and State Machine.
 * @description Core business logic for creating manual invoices and deterministically recalculating
 * invoice statuses based on confirmed payments and Kathmandu due dates.
 */

import type { Database, getDB } from '#/db/index'
import { invoices, invoiceLineItems, payments, leases } from '#/db/schema'
import { eq, and, sql } from 'drizzle-orm'
import { cancellationId } from './cancellations'
import { nprToPaisa } from './money'
import { getTodayInKathmandu, getCurrentDateTimeInKathmandu } from './dates'

/**
 * Deterministically computes and updates the lifecycle status of an invoice.
 *
 * Status Evaluation Hierarchy:
 * 1. `'paid'`: Total confirmed payments (`totalPaid`) >= total invoice amount (`invoice.amount`).
 * 2. `'overdue'`: `invoice.dueDate` < today's date in `Asia/Kathmandu` (evaluated when not fully paid).
 * 3. `'partial'`: `totalPaid` > 0 and `totalPaid` < `invoice.amount` (and dueDate >= today).
 * 4. `'unpaid'`: `totalPaid` === 0 (and dueDate >= today).
 *
 * @param db - The database or active transaction client.
 * @param invoiceId - UUID of the target invoice to recalculate.
 * @returns The newly computed invoice status string ('paid' | 'partial' | 'overdue' | 'unpaid').
 * @throws Error if the invoice with the specified `invoiceId` does not exist.
 *
 * @remarks
 * Invariant: Overdue status takes strict precedence over partial status once the due date has elapsed
 * in `Asia/Kathmandu` time.
 */
export async function recalculateInvoiceStatus(
  db: Database,
  invoiceId: string,
): Promise<string> {
  // Get all confirmed payments for this invoice
  const confirmedPayments = await db.query.payments.findMany({
    where: and(
      eq(payments.invoiceId, invoiceId),
      eq(payments.status, 'confirmed'),
    ),
  })

  const totalPaid = confirmedPayments.reduce((acc, p) => acc + p.amount, 0)

  // Get invoice details
  const invoice = await db.query.invoices.findFirst({
    where: eq(invoices.id, invoiceId),
  })

  if (!invoice) {
    throw new Error(`Invoice with ID ${invoiceId} not found`)
  }

  let newStatus: 'paid' | 'partial' | 'overdue' | 'unpaid' = 'unpaid'
  const today = getTodayInKathmandu()

  if (totalPaid >= invoice.amount) {
    newStatus = 'paid'
  } else if (invoice.dueDate < today) {
    newStatus = 'overdue'
  } else if (totalPaid > 0) {
    newStatus = 'partial'
  } else {
    newStatus = 'unpaid'
  }

  await db
    .update(invoices)
    .set({
      status: newStatus,
      updatedAt: getCurrentDateTimeInKathmandu(),
    })
    .where(eq(invoices.id, invoiceId))

  return newStatus
}

/**
 * Input payload for manually generating an invoice.
 */
export interface CreateManualInvoiceInput {
  /** Target lease UUID identifier */
  leaseId: string
  /** Billing period represented as YYYY-MM */
  period: string
  /** Invoice payment due date represented as YYYY-MM-DD */
  dueDate: string
  /** Array of individual line items representing charges */
  lineItems: {
    /** Description of the line item charge */
    description: string
    /** Amount in Nepalese Rupees (NPR) */
    amountNpr: number
    /** Category of the charge */
    kind: 'rent' | 'utility' | 'adjustment'
  }[]
}

/** Whether an insert failed because the lease already has an invoice for the period. */
function isDuplicatePeriodError(err: any): boolean {
  // Drizzle wraps the D1 error, so the reason is on `cause`.
  return `${err?.message} ${err?.cause?.message}`.includes(
    'UNIQUE constraint failed: invoices.lease_id, invoices.period',
  )
}

/**
 * Creates a new invoice with itemized line items within a database transaction.
 *
 * @param db - The database client instance.
 * @param landlordId - UUID of the authenticated landlord creating the invoice.
 * @param input - The validated invoice creation data.
 * @returns The UUID of the newly created invoice.
 * @throws Error if the lease does not exist or does not belong to `landlordId`.
 * @throws Error if the lease already has an invoice for the period.
 *
 * @remarks
 * Invariants:
 * - Lease ownership is verified against `landlordId` before insertion.
 * - Line item amounts are converted from NPR to integer paisa via `nprToPaisa`.
 * - Invoice amount is set to the sum of line item amounts in integer paisa.
 * - Initial status is evaluated and persisted via `recalculateInvoiceStatus`.
 */
export async function createManualInvoice(
  db: Database,
  landlordId: string,
  input: CreateManualInvoiceInput,
) {
  const runner = async (client: any) => {
    const q = client.query || db.query
    // Verify lease exists and belongs to this landlord
    const lease = await q.leases.findFirst({
      where: and(
        eq(leases.id, input.leaseId),
        eq(leases.landlordId, landlordId),
      ),
    })

    if (!lease) {
      throw new Error(`Lease not found or access denied`)
    }

    const invoiceId = crypto.randomUUID()
    const nowStr = getCurrentDateTimeInKathmandu()

    // Calculate total amount in paisa
    let totalAmountPaisa = 0
    const lineItemInserts = input.lineItems.map((item) => {
      const amountPaisa = nprToPaisa(item.amountNpr)
      totalAmountPaisa += amountPaisa
      return {
        id: crypto.randomUUID(),
        invoiceId,
        description: item.description,
        amount: amountPaisa,
        kind: item.kind,
      }
    })

    // Insert Invoice
    try {
      await client.insert(invoices).values({
        id: invoiceId,
        landlordId,
        leaseId: lease.id,
        tenantId: lease.tenantId,
        period: input.period,
        amount: totalAmountPaisa,
        dueDate: input.dueDate,
        status: 'unpaid',
        createdAt: nowStr,
        updatedAt: nowStr,
      })
    } catch (err) {
      if (isDuplicatePeriodError(err)) {
        throw new Error(
          `This lease already has an invoice for ${input.period}.`,
        )
      }
      throw err
    }

    // Insert Line Items
    if (lineItemInserts.length > 0) {
      await client.insert(invoiceLineItems).values(lineItemInserts)
    }

    // Call recalculate in client context
    await recalculateInvoiceStatus(client, invoiceId)

    return invoiceId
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

/** Input payload for adding a charge to an existing invoice. */
export interface AddInvoiceChargeInput {
  /** Target invoice UUID identifier */
  invoiceId: string
  /** Description of the charge */
  description: string
  /** Amount in Nepalese Rupees (NPR) */
  amountNpr: number
  /** Category of the charge */
  kind: 'utility' | 'adjustment'
}

/**
 * Adds a charge, such as electricity, to an invoice that has already been raised.
 *
 * @param db - D1-backed database client.
 * @param landlordId - UUID of the authenticated landlord.
 * @param input - The validated charge.
 * @returns The invoice's new status.
 * @throws Error if the invoice does not exist or does not belong to `landlordId`.
 *
 * @remarks
 * - The line item and new total are written in one `batch`, which D1 runs as a transaction.
 * - The total is increased in SQL, so two charges added at once both count.
 * - A paid invoice becomes partial (or overdue) again, because more is now owed.
 */
export async function addInvoiceCharge(
  db: ReturnType<typeof getDB>,
  landlordId: string,
  input: AddInvoiceChargeInput,
): Promise<string> {
  const invoice = await db.query.invoices.findFirst({
    where: and(
      eq(invoices.id, input.invoiceId),
      eq(invoices.landlordId, landlordId),
    ),
  })
  if (!invoice) {
    throw new Error('Invoice not found or access denied')
  }

  const amount = nprToPaisa(input.amountNpr)
  await db.batch([
    db.insert(invoiceLineItems).values({
      id: crypto.randomUUID(),
      invoiceId: invoice.id,
      description: input.description,
      amount,
      kind: input.kind,
    }),
    db
      .update(invoices)
      .set({ amount: sql`${invoices.amount} + ${amount}` })
      .where(eq(invoices.id, invoice.id)),
  ])

  return await recalculateInvoiceStatus(db, invoice.id)
}

/**
 * Cancels a charge by adding an offsetting line item, then updates the invoice.
 *
 * @param db - D1-backed database client.
 * @param landlordId - UUID of the authenticated landlord.
 * @param chargeId - UUID of the line item to cancel.
 * @returns The invoice's new status.
 * @throws Error if the charge does not exist or does not belong to `landlordId`.
 * @throws Error if the charge has already been cancelled.
 * @throws Error if the tenant has already paid more than the new total.
 *
 * @remarks
 * The checks are part of the insert, and the total is the sum of the line items, so a refused
 * or repeated cancellation changes nothing.
 */
export async function cancelInvoiceCharge(
  db: ReturnType<typeof getDB>,
  landlordId: string,
  chargeId: string,
): Promise<string> {
  const owned = await db
    .select({ invoiceId: invoiceLineItems.invoiceId })
    .from(invoiceLineItems)
    .innerJoin(invoices, eq(invoiceLineItems.invoiceId, invoices.id))
    .where(
      and(
        eq(invoiceLineItems.id, chargeId),
        eq(invoices.landlordId, landlordId),
        sql`${invoiceLineItems.amount} > 0`,
      ),
    )
  if (owned.length === 0) {
    throw new Error('Charge not found or access denied')
  }
  const { invoiceId } = owned[0]

  const offsetId = cancellationId(chargeId)
  const [inserted] = await db.batch([
    db
      .insert(invoiceLineItems)
      .select(
        sql`SELECT ${offsetId}, c.invoice_id, 'Cancelled: ' || c.description, -c.amount, c.kind
          FROM invoice_line_items c
          JOIN invoices i ON i.id = c.invoice_id
          WHERE c.id = ${chargeId}
            AND NOT EXISTS (SELECT 1 FROM invoice_line_items x WHERE x.id = ${offsetId})
            AND i.amount - c.amount >= COALESCE((
              SELECT SUM(p.amount) FROM payments p
              WHERE p.invoice_id = i.id AND p.status = 'confirmed'
            ), 0)`,
      )
      .returning({ id: invoiceLineItems.id }),
    db
      .update(invoices)
      .set({
        amount: sql`(SELECT SUM(l.amount) FROM invoice_line_items l WHERE l.invoice_id = ${invoiceId})`,
      })
      .where(eq(invoices.id, invoiceId)),
  ])

  if (inserted.length === 0) {
    const existing = await db.query.invoiceLineItems.findFirst({
      where: eq(invoiceLineItems.id, offsetId),
    })
    throw new Error(
      existing
        ? 'This charge has already been cancelled.'
        : 'The tenant has already paid more than the invoice would then total. Cancel the payment first if it was a mistake.',
    )
  }

  return await recalculateInvoiceStatus(db, invoiceId)
}
