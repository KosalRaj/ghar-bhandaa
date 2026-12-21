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
import { eq, like } from 'drizzle-orm'
import { getPlatformProxy } from 'wrangler'
import { getDB } from '#/db/index'
import * as schema from '#/db/schema'
import { bankDetailsSchema } from '#/schemas/landlords'
import { verifyPayment } from '../payments.server'
import {
  acceptTenantInvite,
  createTenantInvite,
  findTenantInvite,
  getPortalInvoice,
  getPortalOverview,
  getTenantIds,
  removeTenantAccess,
  submitTransfer,
} from '../tenant-portal.server'

// Runs against a real, throwaway D1 database built from the project's migrations.
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>
let db: ReturnType<typeof getDB>

const createdAt = '2026-01-01T00:00:00.000Z'
const WEEK = 7 * 86_400_000

beforeAll(async () => {
  proxy = await getPlatformProxy({ persist: false, remoteBindings: false })
  db = getDB(proxy.env.DB)
  const files = readdirSync('drizzle').filter((f) => f.endsWith('.sql'))
  for (const file of files.sort()) {
    const sql = readFileSync(`drizzle/${file}`, 'utf8')
    for (const statement of sql.split('--> statement-breakpoint')) {
      await proxy.env.DB.prepare(statement).run()
    }
  }

  // Two landlords, each with one tenant, lease, invoice and payment.
  for (const n of ['1', '2']) {
    const owned = { landlordId: `landlord${n}`, createdAt }
    await db.insert(schema.user).values({
      id: `user${n}`,
      name: `User ${n}`,
      email: `user${n}@example.com`,
      emailVerified: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    await db.insert(schema.landlords).values({
      id: `landlord${n}`,
      name: `Landlord ${n}`,
      email: `landlord${n}@example.com`,
      createdAt,
    })
    await db
      .insert(schema.properties)
      .values({ ...owned, id: `property${n}`, name: 'Villa', address: 'A' })
    await db.insert(schema.rooms).values({
      ...owned,
      id: `room${n}`,
      propertyId: `property${n}`,
      name: 'Room 1',
    })
    // The same person may rent from both landlords.
    await db.insert(schema.tenants).values({
      ...owned,
      id: `tenant${n}`,
      name: 'T',
      email: 't@example.com',
      notes: 'private note',
    })
    await db.insert(schema.leases).values({
      ...owned,
      id: `lease${n}`,
      roomId: `room${n}`,
      tenantId: `tenant${n}`,
      rentAmount: 1000_00,
      depositAmount: 0,
      billingDay: 1,
      startDate: '2026-01-01',
    })
    await db.insert(schema.invoices).values({
      ...owned,
      id: `invoice${n}`,
      leaseId: `lease${n}`,
      tenantId: `tenant${n}`,
      period: '2026-03',
      amount: 1000_00,
      dueDate: '2026-03-08',
      updatedAt: createdAt,
    })
    await db.insert(schema.payments).values({
      ...owned,
      id: `payment${n}`,
      invoiceId: `invoice${n}`,
      tenantId: `tenant${n}`,
      amount: 400_00,
      method: 'cash',
      status: 'confirmed',
    })
  }
}, 60_000)

afterAll(async () => {
  await proxy.dispose()
})

beforeEach(async () => {
  await db.delete(schema.tenantInvites)
  await db.update(schema.tenants).set({ userId: null })
})

afterEach(() => {
  vi.useRealTimers()
})

describe('tenant invites', () => {
  it('links the login to the tenant, once', async () => {
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    expect(await findTenantInvite(db, token)).toMatchObject({
      tenantId: 'tenant1',
      landlordName: 'Landlord 1',
    })
    await acceptTenantInvite(db, token, 'user1')
    expect(await getTenantIds(db, 'user1')).toEqual(['tenant1'])

    expect(await findTenantInvite(db, token)).toBeNull()
    await expect(acceptTenantInvite(db, token, 'user2')).rejects.toThrow(
      'already used',
    )
    expect(await getTenantIds(db, 'user2')).toEqual([])
  })

  it('lets only one of two simultaneous users accept', async () => {
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    const results = await Promise.allSettled([
      acceptTenantInvite(db, token, 'user1'),
      acceptTenantInvite(db, token, 'user2'),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
  })

  it('does not store the token itself', async () => {
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    const [invite] = await db.select().from(schema.tenantInvites)
    expect(JSON.stringify(invite)).not.toContain(token)
    expect(await findTenantInvite(db, invite.tokenHash)).toBeNull()
  })

  it('expires after 7 days', async () => {
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + WEEK + 1 })
    expect(await findTenantInvite(db, token)).toBeNull()
    await expect(acceptTenantInvite(db, token, 'user1')).rejects.toThrow(
      'expired',
    )
    expect(await getTenantIds(db, 'user1')).toEqual([])
  })

  it('replaces the earlier link', async () => {
    const first = await createTenantInvite(db, 'landlord1', 'tenant1')
    const second = await createTenantInvite(db, 'landlord1', 'tenant1')
    expect(await findTenantInvite(db, first)).toBeNull()
    expect(await findTenantInvite(db, second)).not.toBeNull()
  })

  it("refuses another landlord's tenant, and tenants with access", async () => {
    await expect(
      createTenantInvite(db, 'landlord2', 'tenant1'),
    ).rejects.toThrow('access denied')
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    await acceptTenantInvite(db, token, 'user1')
    await expect(
      createTenantInvite(db, 'landlord1', 'tenant1'),
    ).rejects.toThrow('already has portal access')
  })

  it('removes access and cancels an unused link', async () => {
    const token = await createTenantInvite(db, 'landlord1', 'tenant1')
    await expect(
      removeTenantAccess(db, 'landlord2', 'tenant1'),
    ).rejects.toThrow('access denied')
    expect(await findTenantInvite(db, token)).not.toBeNull()
    await removeTenantAccess(db, 'landlord1', 'tenant1')
    expect(await findTenantInvite(db, token)).toBeNull()

    const next = await createTenantInvite(db, 'landlord1', 'tenant1')
    await acceptTenantInvite(db, next, 'user1')
    await removeTenantAccess(db, 'landlord1', 'tenant1')
    expect(await getTenantIds(db, 'user1')).toEqual([])
  })
})

describe('tenant portal queries', () => {
  it("shows only the tenant's own invoices and payments", async () => {
    const overview = await getPortalOverview(db, ['tenant1'])
    expect(overview.invoices).toHaveLength(1)
    expect(overview.invoices[0]).toMatchObject({
      id: 'invoice1',
      amount: 1000_00,
      paid: 400_00,
      roomName: 'Room 1',
      propertyName: 'Villa',
    })
    expect(overview.payments.map((p) => p.id)).toEqual(['payment1'])

    const both = await getPortalOverview(db, ['tenant1', 'tenant2'])
    expect(both.invoices).toHaveLength(2)
    expect((await getPortalOverview(db, [])).invoices).toEqual([])
  })

  it("refuses someone else's invoice", async () => {
    await expect(getPortalInvoice(db, ['tenant1'], 'invoice2')).rejects.toThrow(
      'Invoice not found',
    )
    await expect(getPortalInvoice(db, [], 'invoice1')).rejects.toThrow(
      'Invoice not found',
    )
  })

  it("shows the bank account of the invoice's own landlord", async () => {
    await db
      .update(schema.landlords)
      .set({ bankName: 'B', bankAccountName: 'N', bankAccountNumber: '001' })
      .where(eq(schema.landlords.id, 'landlord1'))
    const ids = ['tenant1', 'tenant2']
    const first = await getPortalInvoice(db, ids, 'invoice1')
    expect(first.invoice.bankAccountNumber).toBe('001')
    const second = await getPortalInvoice(db, ids, 'invoice2')
    expect(second.invoice.bankAccountNumber).toBeNull()
  })

  it("does not expose the landlord's private notes", async () => {
    const detail = await getPortalInvoice(db, ['tenant1'], 'invoice1')
    expect(detail.invoice.landlordName).toBe('Landlord 1')
    expect(JSON.stringify(detail)).not.toContain('private note')
  })
})

// Each invoice is for 1,000 with 400 already paid, so 600 is owed.
describe('submitTransfer', () => {
  const transfer = (amountNpr: number, bankRef = 'REF-1') => ({
    invoiceId: 'invoice1',
    amountNpr,
    bankRef,
  })
  const submitted = () =>
    db
      .select()
      .from(schema.payments)
      .where(like(schema.payments.bankRef, 'REF-%'))

  afterEach(async () => {
    await db
      .delete(schema.payments)
      .where(like(schema.payments.bankRef, 'REF-%'))
  })

  it('waits for the landlord, whose approval settles the invoice', async () => {
    const id = await submitTransfer(db, ['tenant1'], transfer(600))
    expect(await submitted()).toMatchObject([
      {
        id,
        landlordId: 'landlord1',
        invoiceId: 'invoice1',
        tenantId: 'tenant1',
        amount: 600_00,
        method: 'bank_transfer',
        status: 'pending_verification',
        bankRef: 'REF-1',
        gatewayRef: null,
        rejectionReason: null,
        proofObjectKey: null,
        confirmedAt: null,
      },
    ])
    const { invoice } = await getPortalInvoice(db, ['tenant1'], 'invoice1')
    expect(invoice.paid).toBe(400_00)
    expect(await verifyPayment(db, 'landlord1', id, 'approve')).toBe('paid')
  })

  it('counts pending transfers towards the limit, but not rejected ones', async () => {
    const id = await submitTransfer(db, ['tenant1'], transfer(500))
    await expect(
      submitTransfer(db, ['tenant1'], transfer(100.01)),
    ).rejects.toThrow(/at most NPR\s100\.00/)
    await verifyPayment(db, 'landlord1', id, 'reject')
    await submitTransfer(db, ['tenant1'], transfer(600, 'REF-2'))
    await expect(submitTransfer(db, ['tenant1'], transfer(1))).rejects.toThrow(
      'already covered',
    )
  })

  it('shows the tenant why a transfer was rejected', async () => {
    const id = await submitTransfer(db, ['tenant1'], transfer(600))
    await verifyPayment(db, 'landlord1', id, 'reject', 'Not in my statement')
    const detail = await getPortalInvoice(db, ['tenant1'], 'invoice1')
    expect(detail.payments.find((p) => p.id === id)).toMatchObject({
      status: 'rejected',
      rejectionReason: 'Not in my statement',
    })
  })

  it('accepts only one of two identical submissions', async () => {
    const results = await Promise.allSettled([
      submitTransfer(db, ['tenant1'], transfer(600)),
      submitTransfer(db, ['tenant1'], transfer(600)),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([
      'fulfilled',
      'rejected',
    ])
    expect(await submitted()).toHaveLength(1)
  })

  it("refuses someone else's invoice", async () => {
    for (const tenantIds of [['tenant2'], []]) {
      await expect(submitTransfer(db, tenantIds, transfer(1))).rejects.toThrow(
        'Invoice not found',
      )
    }
    expect(await submitted()).toEqual([])
  })
})

describe('bankDetailsSchema', () => {
  const details = {
    bankName: 'Bank',
    bankAccountName: 'Name',
    bankAccountNumber: '001',
  }

  it('needs all fields or none', () => {
    const empty = { bankName: '', bankAccountName: ' ', bankAccountNumber: '' }
    expect(bankDetailsSchema.safeParse(details).success).toBe(true)
    expect(bankDetailsSchema.safeParse(empty).success).toBe(true)
    for (const key of Object.keys(details)) {
      const partial = { ...details, [key]: ' ' }
      expect(bankDetailsSchema.safeParse(partial).success).toBe(false)
    }
  })
})
