/**
 * @file Automated Monthly Billing.
 * @description Raises rent invoices on each lease's billing day and marks late invoices overdue.
 * Run once a day by the Worker's `scheduled` handler (`src/worker.ts`).
 */

import { and, inArray, lt, sql } from 'drizzle-orm'
import type { getDB } from '#/db/index'
import { invoiceLineItems, invoices } from '#/db/schema'
import {
  addDaysInKathmandu,
  getCurrentDateTimeInKathmandu,
  getTodayInKathmandu,
} from './dates'

/** Days a tenant has to pay, counted from the day the invoice is raised. */
const PAYMENT_TERM_DAYS = 7

/** How far back a run looks for billing days that an earlier run missed. */
const CATCH_UP_DAYS = 3

/** SQLite expression producing a random version 4 UUID, one per row. */
const newUuid = sql.raw(
  `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || ` +
    `substr(hex(randomblob(2)), 2) || '-' || ` +
    `substr('89AB', 1 + (random() & 3), 1) || substr(hex(randomblob(2)), 2) || ` +
    `'-' || hex(randomblob(6)))`,
)

export interface DailyBillingResult {
  /** The Kathmandu date the run was for. */
  today: string
  invoicesCreated: number
  invoicesMarkedOverdue: number
}

/**
 * Raises every rent invoice that has fallen due for billing and marks late invoices overdue.
 *
 * @param db - D1-backed database client.
 * @param today - Kathmandu date to bill for. Defaults to today.
 *
 * @remarks
 * - Safe to repeat: the unique `(lease_id, period)` index means a lease is billed once per month,
 *   and a month the landlord already invoiced by hand is left alone.
 * - Billing days missed in the last few days are caught up, but never a billing day from before
 *   the lease was entered, so adding an existing tenancy does not bill a month already settled.
 * - A lease that starts after its billing day is first billed the following month. The partial
 *   first month is not prorated.
 * - The work is a fixed number of set-based statements, however many leases there are, because D1
 *   limits the queries a Worker may run. They share one `batch`, which D1 runs as a transaction.
 */
export async function runDailyBilling(
  db: ReturnType<typeof getDB>,
  today: string = getTodayInKathmandu(),
): Promise<DailyBillingResult> {
  const now = getCurrentDateTimeInKathmandu()
  const dueDate = addDaysInKathmandu(PAYMENT_TERM_DAYS, today)

  const billingDates = Array.from({ length: CATCH_UP_DAYS + 1 }, (_, daysAgo) =>
    addDaysInKathmandu(-daysAgo, today),
  )

  // Leases store the time they were entered in UTC; Nepal is 5 h 45 min ahead.
  // Selected columns follow the order of the `invoices` table.
  const raiseInvoices = billingDates.map((billingDate) =>
    db
      .insert(invoices)
      .select(
        sql`
          SELECT
            ${newUuid}, landlord_id, id, tenant_id, ${billingDate.slice(0, 7)},
            rent_amount, ${dueDate}, 'unpaid', ${now}, ${now}
          FROM leases
          WHERE status = 'active'
            AND billing_day = ${Number(billingDate.slice(8))}
            AND start_date <= ${billingDate}
            AND (end_date IS NULL OR end_date > ${billingDate})
            AND date(created_at, '+345 minutes') <= ${billingDate}
        `,
      )
      .onConflictDoNothing({ target: [invoices.leaseId, invoices.period] }),
  )

  // Covers the invoices raised above: only they have this timestamp and no items.
  const addRentItems = db.insert(invoiceLineItems).select(
    sql`
      SELECT ${newUuid}, id, 'Monthly Room Rent', amount, 'rent'
      FROM invoices
      WHERE created_at = ${now}
        AND NOT EXISTS (
          SELECT 1 FROM invoice_line_items WHERE invoice_id = invoices.id
        )
    `,
  )

  // Same rule as `recalculateInvoiceStatus`, applied to every late invoice at once.
  const markOverdue = db
    .update(invoices)
    .set({ status: 'overdue', updatedAt: now })
    .where(
      and(
        inArray(invoices.status, ['unpaid', 'partial']),
        lt(invoices.dueDate, today),
        sql`${invoices.amount} > (
          SELECT COALESCE(SUM(p.amount), 0) FROM payments p
          WHERE p.invoice_id = ${invoices.id} AND p.status = 'confirmed'
        )`,
      ),
    )

  // Order matters: line items are added to the invoices raised just before them.
  const [overdue, ...rest] = await db.batch([
    markOverdue,
    ...raiseInvoices,
    addRentItems,
  ])
  const raised = rest.slice(0, raiseInvoices.length)

  return {
    today,
    invoicesCreated: raised.reduce((sum, r) => sum + r.meta.changes, 0),
    invoicesMarkedOverdue: overdue.meta.changes,
  }
}
