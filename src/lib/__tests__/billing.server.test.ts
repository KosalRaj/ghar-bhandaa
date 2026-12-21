import { readFileSync, readdirSync } from 'node:fs'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { getPlatformProxy } from 'wrangler'
import { getDB } from '#/db/index'
import * as schema from '#/db/schema'
import { runDailyBilling } from '../billing.server'
import {
  addInvoiceCharge,
  cancelInvoiceCharge,
  createManualInvoice,
} from '../invoices.server'
import { cancellationId, markCancelled } from '../cancellations'
import { cancelPayment, recordPayment, verifyPayment } from '../payments.server'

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

describe('addInvoiceCharge', () => {
  const electricity = (invoiceId: string, amountNpr = 850.5) => ({
    invoiceId,
    description: 'Electricity (25 units)',
    amountNpr,
    kind: 'utility' as const,
  })

  const raiseInvoice = async () => {
    await addLease('lease')
    await runDailyBilling(db)
    const [invoice] = await db.select().from(schema.invoices)
    return invoice.id
  }

  // Bills for the real today, so invoices are not yet overdue.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-10T06:00Z') })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('adds the item and raises the total', async () => {
    const id = await raiseInvoice()
    expect(await addInvoiceCharge(db, 'landlord', electricity(id))).toBe(
      'unpaid',
    )
    const [invoice] = await db.select().from(schema.invoices)
    expect(invoice.amount).toBe(1_200_050 + 85_050)
    const items = await db.select().from(schema.invoiceLineItems)
    expect(items.map((i) => [i.kind, i.amount]).sort()).toEqual([
      ['rent', 1_200_050],
      ['utility', 85_050],
    ])
  })

  it('counts two charges added at the same time', async () => {
    const id = await raiseInvoice()
    await Promise.all([
      addInvoiceCharge(db, 'landlord', electricity(id, 100)),
      addInvoiceCharge(db, 'landlord', electricity(id, 200)),
    ])
    const [invoice] = await db.select().from(schema.invoices)
    expect(invoice.amount).toBe(1_200_050 + 30_000)
  })

  it('reopens a paid invoice for the new balance only', async () => {
    const id = await raiseInvoice()
    const pay = (amountNpr: number) =>
      recordPayment(db as any, 'landlord', { invoiceId: id, amountNpr })
    await pay(12_000.5)
    expect((await db.select().from(schema.invoices))[0].status).toBe('paid')

    expect(await addInvoiceCharge(db, 'landlord', electricity(id, 100))).toBe(
      'partial',
    )
    await expect(pay(100.01)).rejects.toThrow('exceeds remaining balance')
    await pay(100)
    expect((await db.select().from(schema.invoices))[0].status).toBe('paid')
  })

  it("refuses another landlord's invoice", async () => {
    const id = await raiseInvoice()
    await expect(
      addInvoiceCharge(db, 'someone-else', electricity(id)),
    ).rejects.toThrow('Invoice not found or access denied')
    expect(await db.select().from(schema.invoiceLineItems)).toHaveLength(1)
  })
})

describe('recordPayment by bank transfer', () => {
  beforeEach(async () => {
    await addLease('lease')
    await db.insert(schema.invoices).values({
      ...base,
      id: 'invoice',
      leaseId: 'lease',
      tenantId: 'tenant',
      period: '2026-03',
      amount: 1000_00,
      dueDate: '2999-01-01',
      updatedAt: createdAt,
    })
  })

  it('confirms the transfer, keeps its reference and settles the invoice', async () => {
    await recordPayment(db as any, 'landlord', {
      invoiceId: 'invoice',
      amountNpr: 1000,
      method: 'bank_transfer',
      bankRef: 'NIC-1',
    })
    const [payment] = await db.select().from(schema.payments)
    expect(payment).toMatchObject({
      method: 'bank_transfer',
      status: 'confirmed',
      bankRef: 'NIC-1',
    })
    expect((await db.select().from(schema.invoices))[0].status).toBe('paid')
  })

  it('defaults to cash, without a reference', async () => {
    await recordPayment(db as any, 'landlord', {
      invoiceId: 'invoice',
      amountNpr: 10,
      bankRef: 'ignored',
    })
    const [payment] = await db.select().from(schema.payments)
    expect(payment).toMatchObject({ method: 'cash', bankRef: null })
  })
})

describe('verifyPayment', () => {
  beforeEach(async () => {
    await addLease('lease')
    await db.insert(schema.invoices).values({
      ...base,
      id: 'invoice',
      leaseId: 'lease',
      tenantId: 'tenant',
      period: '2026-03',
      amount: 1000_00,
      dueDate: '2999-01-01',
      updatedAt: createdAt,
    })
  })

  const addTransfer = (id: string, amount: number) =>
    db.insert(schema.payments).values({
      ...base,
      id,
      invoiceId: 'invoice',
      tenantId: 'tenant',
      amount,
      method: 'bank_transfer',
      status: 'pending_verification',
    })
  const invoiceStatus = async () =>
    (await db.select().from(schema.invoices))[0].status
  const paymentStatuses = async () =>
    (await db.select().from(schema.payments)).map((p) => p.status).sort()

  it('approving confirms the payment and settles the invoice', async () => {
    await addTransfer('transfer', 1000_00)
    expect(await verifyPayment(db, 'landlord', 'transfer', 'approve')).toBe(
      'paid',
    )
    expect(await invoiceStatus()).toBe('paid')
    const [payment] = await db.select().from(schema.payments)
    expect(payment.status).toBe('confirmed')
    expect(payment.confirmedAt).not.toBeNull()
  })

  it('rejecting leaves the balance owed', async () => {
    await addTransfer('transfer', 1000_00)
    expect(await verifyPayment(db, 'landlord', 'transfer', 'reject')).toBe(
      'unpaid',
    )
    const [payment] = await db.select().from(schema.payments)
    expect(payment).toMatchObject({ status: 'rejected', confirmedAt: null })
  })

  it.each(['approve', 'reject'] as const)(
    'does not let a decided payment be changed (%s)',
    async (first) => {
      await addTransfer('transfer', 500_00)
      await verifyPayment(db, 'landlord', 'transfer', first)
      const before = await paymentStatuses()
      for (const next of ['approve', 'reject'] as const) {
        await expect(
          verifyPayment(db, 'landlord', 'transfer', next),
        ).rejects.toThrow('already been approved or rejected')
      }
      expect(await paymentStatuses()).toEqual(before)
    },
  )

  it('refuses to approve more than is still owed', async () => {
    await addTransfer('transfer', 1000_00)
    await recordPayment(db as any, 'landlord', {
      invoiceId: 'invoice',
      amountNpr: 0.01,
    })
    await expect(
      verifyPayment(db, 'landlord', 'transfer', 'approve'),
    ).rejects.toThrow('more than the invoice still owes')
    expect(await paymentStatuses()).toEqual([
      'confirmed',
      'pending_verification',
    ])
  })

  it('approves only one of two transfers that would overpay together', async () => {
    await addTransfer('first', 1000_00)
    await addTransfer('second', 1000_00)
    const results = await Promise.allSettled([
      verifyPayment(db, 'landlord', 'first', 'approve'),
      verifyPayment(db, 'landlord', 'second', 'approve'),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(await paymentStatuses()).toEqual([
      'confirmed',
      'pending_verification',
    ])
  })

  it("refuses another landlord's payment", async () => {
    await addTransfer('transfer', 1000_00)
    await expect(
      verifyPayment(db, 'someone-else', 'transfer', 'approve'),
    ).rejects.toThrow('Payment not found or access denied')
    expect(await paymentStatuses()).toEqual(['pending_verification'])
  })
})

describe('cancelling charges and payments', () => {
  beforeEach(async () => {
    await addLease('lease')
    await db.insert(schema.invoices).values({
      ...base,
      id: 'invoice',
      leaseId: 'lease',
      tenantId: 'tenant',
      period: '2026-03',
      amount: 1200_00,
      dueDate: '2999-01-01',
      updatedAt: createdAt,
    })
    await db.insert(schema.invoiceLineItems).values([
      {
        id: 'rent',
        invoiceId: 'invoice',
        description: 'Rent',
        amount: 1000_00,
        kind: 'rent',
      },
      {
        id: 'water',
        invoiceId: 'invoice',
        description: 'Water',
        amount: 200_00,
        kind: 'utility',
      },
    ])
  })

  const pay = (amountNpr: number) =>
    recordPayment(db as any, 'landlord', { invoiceId: 'invoice', amountNpr })
  const getInvoice = async () => (await db.select().from(schema.invoices))[0]
  const getItems = () => db.select().from(schema.invoiceLineItems)

  it('takes a cancelled charge off the total and keeps the original', async () => {
    expect(await cancelInvoiceCharge(db, 'landlord', 'water')).toBe('unpaid')
    expect((await getInvoice()).amount).toBe(1000_00)
    const items = await getItems()
    expect(items.find((i) => i.id === 'water')?.amount).toBe(200_00)
    expect(
      markCancelled(items)
        .map((i) => [i.id, i.cancelled])
        .sort(),
    ).toEqual([
      ['rent', false],
      ['water', true],
    ])
  })

  it('settles the invoice when the rest is already paid', async () => {
    await pay(1000)
    expect(await cancelInvoiceCharge(db, 'landlord', 'water')).toBe('paid')
  })

  it('refuses to cancel a charge that has been paid for', async () => {
    await pay(1000.01)
    await expect(cancelInvoiceCharge(db, 'landlord', 'water')).rejects.toThrow(
      'already paid more',
    )
    expect((await getInvoice()).amount).toBe(1200_00)
    expect(await getItems()).toHaveLength(2)
  })

  it('cancels a charge only once, even at the same moment', async () => {
    const results = await Promise.allSettled([
      cancelInvoiceCharge(db, 'landlord', 'water'),
      cancelInvoiceCharge(db, 'landlord', 'water'),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect((await getInvoice()).amount).toBe(1000_00)
  })

  it('makes a cancelled payment owed again, and allows it to be re-entered', async () => {
    const paymentId = await pay(1200)
    expect((await getInvoice()).status).toBe('paid')
    expect(await cancelPayment(db, 'landlord', paymentId)).toBe('unpaid')
    await pay(1200)
    expect((await getInvoice()).status).toBe('paid')
  })

  it('cancels a payment only once, even at the same moment', async () => {
    const paymentId = await pay(500)
    const results = await Promise.allSettled([
      cancelPayment(db, 'landlord', paymentId),
      cancelPayment(db, 'landlord', paymentId),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(await db.select().from(schema.payments)).toHaveLength(2)
  })

  it('refuses entries that cannot be cancelled', async () => {
    const paymentId = await pay(500)
    await cancelPayment(db, 'landlord', paymentId)
    await cancelInvoiceCharge(db, 'landlord', 'water')
    await db.insert(schema.payments).values(
      (['khalti', 'bank_transfer'] as const).map((method) => ({
        ...base,
        id: method,
        invoiceId: 'invoice',
        tenantId: 'tenant',
        amount: 1_00,
        method,
        status: method === 'khalti' ? 'confirmed' : 'pending_verification',
      })),
    )
    for (const id of ['khalti', 'bank_transfer', cancellationId(paymentId)]) {
      await expect(cancelPayment(db, 'landlord', id)).rejects.toThrow(
        'Only confirmed cash and bank transfer',
      )
    }
    await expect(
      cancelInvoiceCharge(db, 'landlord', cancellationId('water')),
    ).rejects.toThrow('Charge not found')
  })

  it("refuses another landlord's entries", async () => {
    const paymentId = await pay(500)
    await expect(
      cancelInvoiceCharge(db, 'someone-else', 'water'),
    ).rejects.toThrow('access denied')
    await expect(cancelPayment(db, 'someone-else', paymentId)).rejects.toThrow(
      'access denied',
    )
    expect((await getInvoice()).amount).toBe(1200_00)
  })
})
