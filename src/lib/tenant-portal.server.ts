/**
 * @file Tenant Portal Access and Queries.
 * @description Invite links that connect a tenant record to a login, the invoice queries behind
 * the tenant portal, and reporting a bank transfer.
 *
 * @remarks
 * Access is granted by invite link, not by matching email addresses: sign-up does not verify
 * emails, so anyone could register with a tenant's address.
 */

import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm'
import type { getDB } from '#/db/index'
import {
  invoiceLineItems,
  invoices,
  landlords,
  leases,
  payments,
  properties,
  rooms,
  tenantInvites,
  tenants,
} from '#/db/schema'
import { getCurrentDateTimeInKathmandu } from './dates'
import { formatNpr, nprToPaisa } from './money'

type D1Client = ReturnType<typeof getDB>

const INVITE_DAYS = 7

/** Only the hash is stored, so a leaked database does not contain usable links. */
async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

/**
 * Creates a single-use invite for a tenant, replacing any earlier one.
 *
 * @returns The secret token to put in the invite link. It cannot be read again later.
 * @throws Error if the tenant does not belong to `landlordId` or already has access.
 */
export async function createTenantInvite(
  db: D1Client,
  landlordId: string,
  tenantId: string,
): Promise<string> {
  const tenant = await db.query.tenants.findFirst({
    where: and(eq(tenants.id, tenantId), eq(tenants.landlordId, landlordId)),
  })
  if (!tenant) {
    throw new Error('Tenant not found or access denied')
  }
  if (tenant.userId) {
    throw new Error('This tenant already has portal access.')
  }

  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
  const invite = {
    tokenHash: await hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000).toISOString(),
  }
  await db
    .insert(tenantInvites)
    .values({ tenantId, ...invite })
    .onConflictDoUpdate({ target: tenantInvites.tenantId, set: invite })
  return token
}

/** Finds the tenant an unexpired invite token belongs to. */
export async function findTenantInvite(db: D1Client, token: string) {
  const rows = await db
    .select({
      tenantId: tenants.id,
      tenantName: tenants.name,
      email: tenants.email,
      landlordName: landlords.name,
    })
    .from(tenantInvites)
    .innerJoin(tenants, eq(tenantInvites.tenantId, tenants.id))
    .innerJoin(landlords, eq(tenants.landlordId, landlords.id))
    .where(
      and(
        eq(tenantInvites.tokenHash, await hashToken(token)),
        gt(tenantInvites.expiresAt, new Date().toISOString()),
      ),
    )
  return rows.at(0) ?? null
}

/**
 * Uses up an invite, giving `userId` access to the tenant's invoices.
 *
 * @throws Error if the invite is invalid, expired, or already used.
 */
export async function acceptTenantInvite(
  db: D1Client,
  token: string,
  userId: string,
): Promise<void> {
  const tokenHash = await hashToken(token)
  // One batch is one transaction, so an invite cannot be used twice.
  const [linked] = await db.batch([
    db
      .update(tenants)
      .set({ userId })
      .where(
        sql`${tenants.id} IN (
          SELECT v.tenant_id FROM tenant_invites v
          WHERE v.token_hash = ${tokenHash} AND v.expires_at > ${new Date().toISOString()}
        )`,
      )
      .returning({ id: tenants.id }),
    db.delete(tenantInvites).where(eq(tenantInvites.tokenHash, tokenHash)),
  ])
  if (linked.length === 0) {
    throw new Error('This invite link has expired or was already used.')
  }
}

/** Ends a tenant's portal access and cancels any unused invite. */
export async function removeTenantAccess(
  db: D1Client,
  landlordId: string,
  tenantId: string,
): Promise<void> {
  const updated = await db
    .update(tenants)
    .set({ userId: null })
    .where(and(eq(tenants.id, tenantId), eq(tenants.landlordId, landlordId)))
    .returning({ id: tenants.id })
  if (updated.length === 0) {
    throw new Error('Tenant not found or access denied')
  }
  await db.delete(tenantInvites).where(eq(tenantInvites.tenantId, tenantId))
}

/** Ids of the tenant records a login can see. One person may rent from several landlords. */
export async function getTenantIds(
  db: D1Client,
  userId: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.userId, userId))
  return rows.map((row) => row.id)
}

const confirmedPaid = sql<number>`COALESCE((
  SELECT SUM(p.amount) FROM payments p
  WHERE p.invoice_id = ${invoices.id} AND p.status = 'confirmed'
), 0)`

/** Payment columns a tenant may see. */
const paymentColumns = {
  id: payments.id,
  amount: payments.amount,
  method: payments.method,
  status: payments.status,
  reference: sql<
    string | null
  >`COALESCE(${payments.gatewayRef}, ${payments.bankRef})`,
  createdAt: payments.createdAt,
  confirmedAt: payments.confirmedAt,
  rejectionReason: payments.rejectionReason,
}

/** Invoices and payments for the given tenants, newest first. */
export async function getPortalOverview(db: D1Client, tenantIds: string[]) {
  // Not a batch: D1 batches merge columns with the same name, such as the two `name`s here.
  const [invoiceRows, paymentRows] = await Promise.all([
    db
      .select({
        id: invoices.id,
        period: invoices.period,
        amount: invoices.amount,
        paid: confirmedPaid,
        dueDate: invoices.dueDate,
        status: invoices.status,
        roomName: rooms.name,
        propertyName: properties.name,
      })
      .from(invoices)
      .innerJoin(leases, eq(invoices.leaseId, leases.id))
      .innerJoin(rooms, eq(leases.roomId, rooms.id))
      .innerJoin(properties, eq(rooms.propertyId, properties.id))
      .where(inArray(invoices.tenantId, tenantIds))
      .orderBy(desc(invoices.period)),
    db
      .select({
        ...paymentColumns,
        invoiceId: payments.invoiceId,
        period: invoices.period,
      })
      .from(payments)
      .innerJoin(invoices, eq(payments.invoiceId, invoices.id))
      .where(inArray(payments.tenantId, tenantIds))
      .orderBy(desc(payments.createdAt)),
  ])
  return { invoices: invoiceRows, payments: paymentRows }
}

/**
 * One invoice with its charges and payments.
 *
 * @throws Error if the invoice does not belong to one of `tenantIds`.
 */
export async function getPortalInvoice(
  db: D1Client,
  tenantIds: string[],
  invoiceId: string,
) {
  const rows = await db
    .select({
      id: invoices.id,
      period: invoices.period,
      amount: invoices.amount,
      paid: confirmedPaid,
      dueDate: invoices.dueDate,
      status: invoices.status,
      roomName: rooms.name,
      propertyName: properties.name,
      landlordName: landlords.name,
      landlordEmail: landlords.email,
      landlordPhone: landlords.phone,
      bankName: landlords.bankName,
      bankAccountName: landlords.bankAccountName,
      bankAccountNumber: landlords.bankAccountNumber,
    })
    .from(invoices)
    .innerJoin(leases, eq(invoices.leaseId, leases.id))
    .innerJoin(rooms, eq(leases.roomId, rooms.id))
    .innerJoin(properties, eq(rooms.propertyId, properties.id))
    .innerJoin(landlords, eq(invoices.landlordId, landlords.id))
    .where(
      and(eq(invoices.id, invoiceId), inArray(invoices.tenantId, tenantIds)),
    )
  if (rows.length === 0) {
    throw new Error('Invoice not found')
  }

  const [lineItems, paymentRows] = await Promise.all([
    db
      .select({
        id: invoiceLineItems.id,
        description: invoiceLineItems.description,
        amount: invoiceLineItems.amount,
      })
      .from(invoiceLineItems)
      .where(eq(invoiceLineItems.invoiceId, invoiceId)),
    db
      .select(paymentColumns)
      .from(payments)
      .where(eq(payments.invoiceId, invoiceId))
      .orderBy(desc(payments.createdAt)),
  ])
  return { invoice: rows[0], lineItems, payments: paymentRows }
}

/**
 * Records a bank transfer reported by a tenant, for the landlord to verify.
 *
 * @returns The id of the new payment.
 * @throws Error if the invoice does not belong to one of `tenantIds`.
 * @throws Error if the amount is more than is owed after confirmed and pending payments.
 *
 * @remarks
 * The balance check is part of the insert, so submitting twice at once cannot exceed it. The
 * invoice status does not change until the landlord approves the transfer.
 */
export async function submitTransfer(
  db: D1Client,
  tenantIds: string[],
  input: { invoiceId: string; amountNpr: number; bankRef: string },
): Promise<string> {
  const isOwnInvoice = and(
    eq(invoices.id, input.invoiceId),
    inArray(invoices.tenantId, tenantIds),
  )
  // Table names are written out because Drizzle drops them in single-table selects.
  const available = sql<number>`(invoices.amount - COALESCE((
    SELECT SUM(p.amount) FROM payments p
    WHERE p.invoice_id = invoices.id
      AND p.status IN ('confirmed', 'pending_verification')
  ), 0))`
  const amount = nprToPaisa(input.amountNpr)
  const id = crypto.randomUUID()

  const inserted = await db
    .insert(payments)
    .select(
      sql`SELECT ${id}, landlord_id, id, tenant_id, ${amount}, 'bank_transfer',
          'pending_verification', NULL, ${input.bankRef}, NULL, NULL,
          ${getCurrentDateTimeInKathmandu()}, NULL
        FROM invoices
        WHERE ${isOwnInvoice} AND ${amount} > 0 AND ${amount} <= ${available}`,
    )
    .returning({ id: payments.id })
  if (inserted.length > 0) return id

  const found = await db
    .select({ available })
    .from(invoices)
    .where(isOwnInvoice)
  if (found.length === 0) {
    throw new Error('Invoice not found')
  }
  throw new Error(
    found[0].available > 0
      ? `The amount can be at most ${formatNpr(found[0].available)}, counting transfers still being checked.`
      : 'This invoice is already covered by your payments.',
  )
}
