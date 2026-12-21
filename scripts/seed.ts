/**
 * @file Local development seed (`pnpm db:seed`).
 * @description Creates a dev landlord login plus sample rental data in the local D1 database.
 *
 * @remarks
 * - Local only: remote bindings are disabled, so this can never write to production.
 * - Safe to re-run: exits without changes if the dev account already exists.
 */

import { hashPassword } from 'better-auth/crypto'
import { getPlatformProxy } from 'wrangler'
import { getDB } from '#/db/index'
import * as schema from '#/db/schema'
import { addDaysInKathmandu, getTodayInKathmandu } from '#/lib/dates'
import { recalculateInvoiceStatus } from '#/lib/invoices.server'
import { nprToPaisa } from '#/lib/money'

const DEV_EMAIL = 'dev@example.com'
const DEV_PASSWORD = 'devpassword123'
const DEV_NAME = 'Dev Landlord'

const today = getTodayInKathmandu()
const now = new Date()
const createdAt = now.toISOString()

/** Returns the `YYYY-MM` period the given number of months before the current one. */
function periodMonthsAgo(months: number): string {
  const [year, month] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1 - months, 1))
    .toISOString()
    .slice(0, 7)
}

function buildSampleData(landlordId: string) {
  const base = () => ({ id: crypto.randomUUID(), landlordId, createdAt })

  const villa = {
    ...base(),
    name: 'Kathmandu Villa',
    address: 'Baluwatar, Kathmandu',
  }
  const heights = {
    ...base(),
    name: 'Patan Heights',
    address: 'Jawalakhel, Lalitpur',
  }

  const room = (propertyId: string, name: string, floor: string) => ({
    ...base(),
    propertyId,
    name,
    floor,
  })
  const room101 = room(villa.id, 'Room 101', 'Ground Floor')
  const room201 = room(villa.id, 'Room 201', '1st Floor')
  const flat1A = room(heights.id, 'Flat 1A', '1st Floor')
  const flat2B = room(heights.id, 'Flat 2B', '2nd Floor')
  const vacant = room(villa.id, 'Room 202', '1st Floor')

  const tenant = (name: string, email: string, phone: string) => ({
    ...base(),
    name,
    email,
    phone,
  })
  const sita = tenant('Sita Sharma', 'sita@example.com', '9800000001')
  const ram = tenant('Ram Thapa', 'ram@example.com', '9800000002')
  const maya = tenant('Maya Gurung', 'maya@example.com', '9800000003')
  const bikash = tenant('Bikash Rai', 'bikash@example.com', '9800000004')

  const lease = (roomId: string, tenantId: string, rentNpr: number) => ({
    ...base(),
    roomId,
    tenantId,
    rentAmount: nprToPaisa(rentNpr),
    depositAmount: nprToPaisa(rentNpr * 2),
    billingDay: 1,
    startDate: `${periodMonthsAgo(6)}-01`,
  })
  const sitaLease = lease(room101.id, sita.id, 12000)
  const ramLease = lease(room201.id, ram.id, 15000)
  const mayaLease = lease(flat1A.id, maya.id, 25000)
  const bikashLease = {
    ...lease(flat2B.id, bikash.id, 22000),
    status: 'ended',
    endDate: `${periodMonthsAgo(1)}-01`,
  }

  const invoices: (typeof schema.invoices.$inferInsert)[] = []
  const lineItems: (typeof schema.invoiceLineItems.$inferInsert)[] = []
  const payments: (typeof schema.payments.$inferInsert)[] = []

  /** Adds an invoice (rent + electricity) and an optional payment towards it. */
  function addInvoice(
    forLease: typeof sitaLease,
    period: string,
    dueDate: string,
    payment?: {
      npr: number | 'full'
      method: 'cash' | 'bank_transfer'
      pending?: boolean
    },
  ) {
    const { tenantId } = forLease
    const invoiceId = crypto.randomUUID()
    const electricity = nprToPaisa(850)
    const amount = forLease.rentAmount + electricity

    invoices.push({
      id: invoiceId,
      landlordId,
      leaseId: forLease.id,
      tenantId,
      period,
      amount,
      dueDate,
      createdAt,
      updatedAt: createdAt,
    })
    lineItems.push(
      {
        id: crypto.randomUUID(),
        invoiceId,
        description: 'Monthly Room Rent',
        amount: forLease.rentAmount,
        kind: 'rent',
      },
      {
        id: crypto.randomUUID(),
        invoiceId,
        description: 'Electricity Charge',
        amount: electricity,
        kind: 'utility',
      },
    )
    if (payment) {
      payments.push({
        ...base(),
        invoiceId,
        tenantId,
        amount: payment.npr === 'full' ? amount : nprToPaisa(payment.npr),
        method: payment.method,
        status: payment.pending ? 'pending_verification' : 'confirmed',
        bankRef: payment.method === 'bank_transfer' ? 'DEV-TRANSFER' : null,
        confirmedAt: payment.pending ? null : createdAt,
      })
    }
  }

  const current = periodMonthsAgo(0)
  const last = periodMonthsAgo(1)
  const twoAgo = periodMonthsAgo(2)
  const upcoming = addDaysInKathmandu(7, today)
  const cashInFull = { npr: 'full', method: 'cash' } as const

  // Together these cover every invoice status: paid, partial, overdue, unpaid.
  addInvoice(sitaLease, last, `${last}-07`, cashInFull)
  addInvoice(sitaLease, current, upcoming, { npr: 5000, method: 'cash' })
  addInvoice(ramLease, last, `${last}-07`)
  addInvoice(ramLease, current, upcoming)
  addInvoice(mayaLease, last, `${last}-07`, {
    npr: 'full',
    method: 'bank_transfer',
  })
  addInvoice(mayaLease, current, upcoming, {
    npr: 'full',
    method: 'bank_transfer',
    pending: true,
  })
  addInvoice(bikashLease, twoAgo, `${twoAgo}-07`, cashInFull)

  return {
    properties: [villa, heights],
    rooms: [room101, room201, flat1A, flat2B, vacant],
    tenants: [sita, ram, maya, bikash],
    leases: [sitaLease, ramLease, mayaLease, bikashLease],
    invoices,
    lineItems,
    payments,
  }
}

async function seed(db: ReturnType<typeof getDB>) {
  const existing = await db.query.user.findFirst({
    where: (table, { eq }) => eq(table.email, DEV_EMAIL),
  })
  if (existing) {
    console.log(`${DEV_EMAIL} already exists, so nothing was changed.`)
    return
  }

  const landlordId = crypto.randomUUID()
  const data = buildSampleData(landlordId)

  // One batch is one D1 transaction. Rows are inserted individually to stay
  // under D1's limit of 100 bound parameters per statement.
  await db.batch([
    db.insert(schema.user).values({
      id: landlordId,
      name: DEV_NAME,
      email: DEV_EMAIL,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(schema.account).values({
      id: crypto.randomUUID(),
      accountId: landlordId,
      providerId: 'credential',
      userId: landlordId,
      password: await hashPassword(DEV_PASSWORD),
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(schema.landlords).values({
      id: landlordId,
      name: DEV_NAME,
      email: DEV_EMAIL,
      phone: '9800000000',
      createdAt,
    }),
    ...data.properties.map((row) => db.insert(schema.properties).values(row)),
    ...data.rooms.map((row) => db.insert(schema.rooms).values(row)),
    ...data.tenants.map((row) => db.insert(schema.tenants).values(row)),
    ...data.leases.map((row) => db.insert(schema.leases).values(row)),
    ...data.invoices.map((row) => db.insert(schema.invoices).values(row)),
    ...data.lineItems.map((row) =>
      db.insert(schema.invoiceLineItems).values(row),
    ),
    ...data.payments.map((row) => db.insert(schema.payments).values(row)),
  ])

  for (const invoice of data.invoices) {
    await recalculateInvoiceStatus(db, invoice.id)
  }

  console.log('Seeded the local database. Log in with:')
  console.log(`  Email:    ${DEV_EMAIL}`)
  console.log(`  Password: ${DEV_PASSWORD}`)
}

const proxy = await getPlatformProxy<{ DB: D1Database }>({
  remoteBindings: false,
})
try {
  await seed(getDB(proxy.env.DB))
} finally {
  await proxy.dispose()
}
