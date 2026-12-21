import { readFileSync, readdirSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { getDB } from '#/db/index'
import * as schema from '#/db/schema'
import { runDailyBilling } from '../billing.server'
import { createManualInvoice } from '../invoices.server'

// Runs against a real, throwaway D1 database built from the project's migrations.
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>
let db: ReturnType<typeof getDB>

beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false, remoteBindings: false })
  db = getDB(proxy.env.DB)
  for (const file of readdirSync('drizzle').filter((f) => f.endsWith('.sql'))) {
    const statements = readFileSync(`drizzle/${file}`, 'utf8').split(
      '--> statement-breakpoint',
    )
    for (const statement of statements) {
      await proxy.env.DB.prepare(statement).run()
    }
  }
}, 60_000)

afterAll(async () => {
  await proxy.dispose()
})

const createdAt = '2026-01-01T00:00:00.000Z'
const base = { landlordId: 'landlord', createdAt }

beforeEach(async () => {
  for (const table of [
    schema.payments,
    schema.invoiceLineItems,
    schema.invoices,
    schema.leases,
    schema.tenants,
    schema.rooms,
    schema.properties,
    schema.landlords,
  ]) {
    await db.delete(table)
  }
  await db
    .insert(schema.landlords)
    .values({ id: 'landlord', name: 'L', email: 'l@example.com', createdAt })
  await db
    .insert(schema.properties)
    .values({ ...base, id: 'property', name: 'P', address: 'A' })
  await db
    .insert(schema.rooms)
    .values({ ...base, id: 'room', propertyId: 'property', name: 'R' })
  await db
    .insert(schema.tenants)
    .values({ ...base, id: 'tenant', name: 'T', email: 't@example.com' })
})

const addLease = (
  id: string,
  overrides: Partial<typeof schema.leases.$inferInsert> = {},
) =>
  db.insert(schema.leases).values({
    ...base,
    id,
    roomId: 'room',
    tenantId: 'tenant',
    rentAmount: 1_200_050,
    depositAmount: 0,
    billingDay: 10,
    startDate: '2026-01-01',
    ...overrides,
  })

const invoicePeriods = async () =>
  (await db.select().from(schema.invoices)).map((i) => i.period).sort()

describe('runDailyBilling', () => {
  it('raises an itemized rent invoice on the billing day', async () => {
    await addLease('lease')
    const result = await runDailyBilling(db, '2026-03-10')
    expect(result).toEqual({
      today: '2026-03-10',
      invoicesCreated: 1,
      invoicesMarkedOverdue: 0,
    })

    const [invoice] = await db.select().from(schema.invoices)
    expect(invoice).toMatchObject({
      landlordId: 'landlord',
      leaseId: 'lease',
      tenantId: 'tenant',
      period: '2026-03',
      amount: 1_200_050,
      dueDate: '2026-03-17',
      status: 'unpaid',
    })
    expect(invoice.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(await db.select().from(schema.invoiceLineItems)).toMatchObject([
      {
        invoiceId: invoice.id,
        description: 'Monthly Room Rent',
        amount: 1_200_050,
        kind: 'rent',
      },
    ])
  })

  it('never bills the same month twice', async () => {
    await addLease('lease')
    await Promise.all([
      runDailyBilling(db, '2026-03-10'),
      runDailyBilling(db, '2026-03-10'),
    ])
    expect((await runDailyBilling(db, '2026-03-11')).invoicesCreated).toBe(0)
    expect(await invoicePeriods()).toEqual(['2026-03'])
    expect(await db.select().from(schema.invoiceLineItems)).toHaveLength(1)

    await runDailyBilling(db, '2026-04-10')
    expect(await invoicePeriods()).toEqual(['2026-03', '2026-04'])
  })

  it('bills many leases in one run, each with its own invoice and item', async () => {
    for (let i = 0; i < 60; i++) {
      await addLease(`lease-${i}`, { rentAmount: 1000 + i })
    }
    expect((await runDailyBilling(db, '2026-03-10')).invoicesCreated).toBe(60)

    const invoices = await db.select().from(schema.invoices)
    const items = await db.select().from(schema.invoiceLineItems)
    const itemAmounts = new Map(items.map((i) => [i.invoiceId, i.amount]))
    expect(itemAmounts.size).toBe(60)
    for (const invoice of invoices) {
      expect(itemAmounts.get(invoice.id)).toBe(invoice.amount)
    }
  })

  it('leaves a month the landlord already invoiced alone', async () => {
    await addLease('lease')
    const id = await createManualInvoice(db as any, 'landlord', {
      leaseId: 'lease',
      period: '2026-03',
      dueDate: '2026-03-20',
      lineItems: [
        { description: 'Rent', amountNpr: 500, kind: 'rent' },
        { description: 'Water', amountNpr: 20, kind: 'utility' },
      ],
    })
    expect((await runDailyBilling(db, '2026-03-10')).invoicesCreated).toBe(0)
    const invoices = await db.select().from(schema.invoices)
    expect(invoices).toMatchObject([{ id, amount: 52_000 }])
    expect(await db.select().from(schema.invoiceLineItems)).toHaveLength(2)
  })

  it('explains the conflict when a month is invoiced by hand after billing', async () => {
    await addLease('lease')
    await runDailyBilling(db, '2026-03-10')
    await expect(
      createManualInvoice(db as any, 'landlord', {
        leaseId: 'lease',
        period: '2026-03',
        dueDate: '2026-03-20',
        lineItems: [{ description: 'Rent', amountNpr: 500, kind: 'rent' }],
      }),
    ).rejects.toThrow('This lease already has an invoice for 2026-03.')
  })

  it('catches up a missed run, including across a month end', async () => {
    await addLease('lease', { billingDay: 28 })
    expect((await runDailyBilling(db, '2026-03-03')).invoicesCreated).toBe(1)
    expect(await invoicePeriods()).toEqual(['2026-02'])
    const [invoice] = await db.select().from(schema.invoices)
    expect(invoice.dueDate).toBe('2026-03-10')
  })

  it.each([
    ['before the billing day', {}, '2026-03-09'],
    ['long after the billing day', {}, '2026-03-14'],
    ['for an ended lease', { status: 'ended' }, '2026-03-10'],
    ['before the lease starts', { startDate: '2026-03-11' }, '2026-03-10'],
    ['once the end date is reached', { endDate: '2026-03-10' }, '2026-03-10'],
    [
      // 18:30 UTC on the 10th is already the 11th in Kathmandu.
      'for a billing day before the lease was entered',
      { createdAt: '2026-03-10T18:30:00.000Z' },
      '2026-03-11',
    ],
  ])('does not bill %s', async (_name, overrides, today) => {
    await addLease('lease', overrides)
    expect((await runDailyBilling(db, today)).invoicesCreated).toBe(0)
  })

  it('bills a lease entered on its billing day at the next run', async () => {
    // 18:00 UTC on the 10th is 23:45 on the 10th in Kathmandu.
    await addLease('lease', { createdAt: '2026-03-10T18:00:00.000Z' })
    expect((await runDailyBilling(db, '2026-03-11')).invoicesCreated).toBe(1)
  })

  it('marks only late, not fully paid invoices overdue', async () => {
    const invoice = (id: string, dueDate: string, status: string) => ({
      ...base,
      id,
      leaseId: id,
      tenantId: 'tenant',
      period: '2026-02',
      amount: 1000,
      dueDate,
      status,
      updatedAt: createdAt,
    })
    const rows = [
      invoice('late-unpaid', '2026-03-04', 'unpaid'),
      invoice('late-partial', '2026-03-04', 'partial'),
      invoice('late-settled', '2026-03-04', 'partial'),
      invoice('late-paid', '2026-03-04', 'paid'),
      invoice('due-today', '2026-03-05', 'unpaid'),
    ]
    for (const row of rows) await addLease(row.id, { billingDay: 20 })
    await db.insert(schema.invoices).values(rows)
    const payment = (invoiceId: string, amount: number, status: string) => ({
      ...base,
      id: `${invoiceId}-${status}`,
      invoiceId,
      tenantId: 'tenant',
      amount,
      method: 'cash',
      status,
    })
    await db
      .insert(schema.payments)
      .values([
        payment('late-unpaid', 1000, 'pending_verification'),
        payment('late-partial', 400, 'confirmed'),
        payment('late-settled', 1000, 'confirmed'),
      ])

    const result = await runDailyBilling(db, '2026-03-05')
    expect(result.invoicesMarkedOverdue).toBe(2)
    const overdue = (await db.select().from(schema.invoices))
      .filter((i) => i.status === 'overdue')
      .map((i) => i.id)
      .sort()
    expect(overdue).toEqual(['late-partial', 'late-unpaid'])
  })
})
