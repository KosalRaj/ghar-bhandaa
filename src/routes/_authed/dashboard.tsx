import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  getDashboardData,
  createManualInvoiceFn,
} from '#/server/invoices.functions'
import { getLeases } from '#/server/leases.functions'
import { formatNpr } from '#/lib/money'
import {
  addDaysInKathmandu,
  formatDateInKathmandu,
  getTodayInKathmandu,
} from '#/lib/dates'
import {
  PageHeader,
  RegistryFrame,
  StatusBadge,
  useRegistry,
} from '#/components/portal/registry'
import { VerifyTransferActions } from '#/components/portal/VerifyTransferActions'
import { Card, CardPanel } from '#/components/ui/card'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '#/components/ui/meter'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { Tabs, TabsList, TabsTab } from '#/components/ui/tabs'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '#/components/ui/dialog'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectPopup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { DatePicker } from '#/components/ui/date-picker'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { AnimatedNumber } from '#/components/ui/animated-number'
import { toastManager } from '#/components/ui/toast'
import {
  AlertCircle,
  ArrowRight,
  FileSignature,
  FileText,
  Plus,
  Receipt,
  Trash2,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

export const Route = createFileRoute('/_authed/dashboard')({
  loader: async () => {
    const dashboard = await getDashboardData()
    const leasesList = await getLeases()
    return {
      stats: dashboard.stats,
      invoices: dashboard.invoices,
      pendingTransfers: dashboard.pendingTransfers,
      leases: leasesList.filter((l) => l.status === 'active'),
    }
  },
  component: DashboardPage,
})

const STATUS_SUMMARY = [
  { status: 'paid', label: 'Paid', dot: 'bg-success' },
  { status: 'partial', label: 'Partial', dot: 'bg-warning' },
  { status: 'unpaid', label: 'Unpaid', dot: 'bg-muted-foreground/64' },
  { status: 'overdue', label: 'Overdue', dot: 'bg-destructive' },
] as const

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string
  value: string | number
  hint: string
  icon: LucideIcon
}) {
  return (
    <Card>
      <CardPanel className="flex flex-col gap-2 p-5">
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span className="text-sm font-medium">{label}</span>
          <Icon className="size-4" aria-hidden="true" />
        </div>
        <div className="text-2xl font-semibold tracking-tight">
          <AnimatedNumber value={value} />
        </div>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardPanel>
    </Card>
  )
}

function DashboardPage() {
  const { stats, invoices, leases, pendingTransfers } = Route.useLoaderData()
  const router = useRouter()

  // Filtering State
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'paid' | 'partial' | 'unpaid' | 'overdue'
  >('all')

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [selectedLeaseId, setSelectedLeaseId] = useState('')
  const [period, setPeriod] = useState(() => {
    const today = getTodayInKathmandu() // YYYY-MM-DD
    return today.substring(0, 7) // YYYY-MM
  })
  const [dueDate, setDueDate] = useState(() => addDaysInKathmandu(7))
  const [lineItems, setLineItems] = useState<
    {
      description: string
      amountNpr: number
      kind: 'rent' | 'utility' | 'adjustment'
    }[]
  >([{ description: 'Rent', amountNpr: 0, kind: 'rent' }])

  const [formError, setFormError] = useState<string | null>(null)
  const [formSubmitting, setFormSubmitting] = useState(false)

  // Handle Lease Change to populate default rent amount
  const handleLeaseChange = (leaseId: string) => {
    setSelectedLeaseId(leaseId)
    const lease = leases.find((l) => l.id === leaseId)
    if (lease) {
      setLineItems([
        {
          description: `Rent - ${lease.roomName}`,
          amountNpr: lease.rentAmount / 100, // convert paisa to NPR
          kind: 'rent',
        },
      ])
    }
  }

  // Handle Add/Remove Line Items
  const addLineItem = () => {
    setLineItems([
      ...lineItems,
      { description: '', amountNpr: 0, kind: 'utility' },
    ])
  }

  const removeLineItem = (index: number) => {
    if (lineItems.length === 1) return
    setLineItems(lineItems.filter((_, i) => i !== index))
  }

  const updateLineItem = (index: number, key: string, value: any) => {
    setLineItems(
      lineItems.map((item, i) =>
        i === index ? { ...item, [key]: value } : item,
      ),
    )
  }

  // Handle Manual Invoice Submission
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!selectedLeaseId) {
      setFormError('Please select an active lease')
      return
    }

    if (lineItems.some((item) => !item.description || item.amountNpr <= 0)) {
      setFormError(
        'All line items must have a description and an amount greater than 0',
      )
      return
    }

    setFormSubmitting(true)

    try {
      await createManualInvoiceFn({
        data: {
          leaseId: selectedLeaseId,
          period,
          dueDate,
          lineItems,
        },
      })
      setShowCreateModal(false)
      // Reset Form
      setSelectedLeaseId('')
      setLineItems([{ description: 'Rent', amountNpr: 0, kind: 'rent' }])
      toastManager.add({
        type: 'success',
        title: 'Invoice Created',
        description: `Successfully generated manual invoice for period ${period}.`,
      })
      // Invalidate router cache to refresh statistics and lists
      router.invalidate()
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create invoice')
    } finally {
      setFormSubmitting(false)
    }
  }

  // Filter invoices
  const filteredInvoices = invoices.filter((inv) => {
    if (statusFilter === 'all') return true
    return inv.status === statusFilter
  })
  const registry = useRegistry(
    filteredInvoices,
    (inv) =>
      `${inv.period} ${inv.tenantName} ${inv.roomName} ${inv.propertyName}`,
  )

  const totalBilled = stats.totalCollected + stats.totalOutstanding
  const collectionRate =
    totalBilled > 0 ? Math.round((stats.totalCollected / totalBilled) * 100) : 0
  const openInvoices = invoices.filter((inv) => inv.status !== 'paid').length

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        description="Rent collection and invoice activity across your properties."
        action={
          <Button onClick={() => setShowCreateModal(true)}>
            <Plus aria-hidden="true" />
            Raise Manual Invoice
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Collected"
          value={formatNpr(stats.totalCollected)}
          hint="Confirmed payments to date"
          icon={Wallet}
        />
        <StatCard
          label="Total Outstanding"
          value={formatNpr(stats.totalOutstanding)}
          hint={`Across ${openInvoices} open ${openInvoices === 1 ? 'invoice' : 'invoices'}`}
          icon={Receipt}
        />
        <StatCard
          label="Active Leases"
          value={stats.activeLeasesCount}
          hint="Agreements currently in effect"
          icon={FileSignature}
        />
        <StatCard
          label="Overdue Invoices"
          value={stats.overdueInvoicesCount}
          hint={
            stats.overdueInvoicesCount > 0
              ? 'Past due and need follow-up'
              : 'Nothing is past due'
          }
          icon={TriangleAlert}
        />
      </div>

      <Card>
        <CardPanel className="flex flex-col gap-5 p-5 lg:flex-row lg:items-center lg:gap-10">
          <Meter value={collectionRate} className="flex-1">
            <div className="flex items-center justify-between gap-2">
              <MeterLabel>Collection rate</MeterLabel>
              <MeterValue>
                {(_formatted, value) => `${value}% of billed rent`}
              </MeterValue>
            </div>
            <MeterTrack className="rounded-full">
              <MeterIndicator className="rounded-full" />
            </MeterTrack>
          </Meter>
          <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
            {STATUS_SUMMARY.map(({ status, label, dot }) => (
              <div key={status} className="flex flex-col gap-1">
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${dot}`}
                  />
                  {label}
                </dt>
                <dd className="font-semibold tabular-nums">
                  {invoices.filter((inv) => inv.status === status).length}
                </dd>
              </div>
            ))}
          </dl>
        </CardPanel>
      </Card>

      {pendingTransfers.length > 0 && (
        <Card>
          <CardPanel className="p-5">
            <h2 className="text-sm font-semibold">Transfers to verify</h2>
            <p className="text-sm text-muted-foreground">
              Match each transfer with your bank statement before approving it.
            </p>
            <ul className="mt-3 divide-y">
              {pendingTransfers.map((transfer) => (
                <li
                  key={transfer.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      to="/invoices/$invoiceId"
                      params={{ invoiceId: transfer.invoiceId }}
                      className="text-sm font-medium underline-offset-4 hover:underline"
                    >
                      {transfer.tenantName}, {transfer.period}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {transfer.roomName}, received{' '}
                      {formatDateInKathmandu(transfer.createdAt)}
                      {transfer.bankRef && `, ref ${transfer.bankRef}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-sm font-semibold tabular-nums">
                      {formatNpr(transfer.amount)}
                    </span>
                    <VerifyTransferActions
                      payment={transfer}
                      tenantName={transfer.tenantName}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </CardPanel>
        </Card>
      )}

      <RegistryFrame
        title="Invoices"
        description="All rental invoices, ordered by due date."
        searchPlaceholder="Search by tenant, room, or period"
        registry={registry}
        filters={
          <Tabs
            value={statusFilter}
            onValueChange={(val) => {
              setStatusFilter(val)
              registry.setPage(0)
            }}
          >
            <TabsList size="sm">
              <TabsTab value="all">All</TabsTab>
              <TabsTab value="paid">Paid</TabsTab>
              <TabsTab value="unpaid">Unpaid</TabsTab>
              <TabsTab value="partial">Partial</TabsTab>
              <TabsTab value="overdue">Overdue</TabsTab>
            </TabsList>
          </Tabs>
        }
        empty={
          <Empty>
            <EmptyMedia variant="icon">
              <FileText aria-hidden="true" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No Invoices Found</EmptyTitle>
              <EmptyDescription>
                {statusFilter === 'all'
                  ? 'No invoices have been recorded yet. Click "Raise Manual Invoice" to create one.'
                  : `No invoices currently match the "${statusFilter}" filter.`}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => setShowCreateModal(true)} size="sm">
                <Plus className="size-4" aria-hidden="true" />
                Raise Manual Invoice
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        {/* Desktop View */}
        <div className="-mx-px hidden md:block">
          <Table variant="card">
            <TableHeader>
              <TableRow>
                <TableHead>Period</TableHead>
                <TableHead>Tenant</TableHead>
                <TableHead>Room & Property</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {registry.rows.map((inv) => (
                <TableRow key={inv.id}>
                  <TableCell className="font-semibold">{inv.period}</TableCell>
                  <TableCell>{inv.tenantName}</TableCell>
                  <TableCell>
                    <div className="font-medium">{inv.roomName}</div>
                    <div className="text-xs text-muted-foreground">
                      {inv.propertyName}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-semibold">
                    {formatNpr(inv.amount)}
                  </TableCell>
                  <TableCell>{inv.dueDate}</TableCell>
                  <TableCell>
                    <StatusBadge status={inv.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      render={
                        <Link
                          to="/invoices/$invoiceId"
                          params={{ invoiceId: inv.id }}
                        >
                          Details{' '}
                          <ArrowRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      }
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile View: Compact Card List */}
        <div className="relative flex flex-col gap-3 px-4 pb-1 md:hidden">
          {registry.rows.map((inv) => (
            <div
              key={inv.id}
              className="p-4 rounded-2xl border bg-card flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm">{inv.period}</span>
                <StatusBadge status={inv.status} />
              </div>
              <div className="text-xs space-y-1 text-muted-foreground">
                <div className="font-medium text-foreground text-sm">
                  {inv.tenantName}
                </div>
                <div>
                  {inv.roomName} • {inv.propertyName}
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="text-foreground font-semibold text-base">
                    {formatNpr(inv.amount)}
                  </span>
                  <span className="text-[11px]">Due: {inv.dueDate}</span>
                </div>
              </div>
              <div className="pt-2 border-t flex justify-end">
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link
                      to="/invoices/$invoiceId"
                      params={{ invoiceId: inv.id }}
                    >
                      Details{' '}
                      <ArrowRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  }
                />
              </div>
            </div>
          ))}
        </div>
      </RegistryFrame>

      {/* Manual Invoice Creation Modal */}
      <Dialog open={showCreateModal} onOpenChange={setShowCreateModal}>
        <DialogPopup className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Raise Manual Invoice</DialogTitle>
            <DialogDescription>
              Issue a manual invoice with custom rent and utility line items.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateInvoice} className="contents">
            <DialogPanel className="flex flex-col gap-4">
              {formError && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{formError}</AlertDescription>
                </Alert>
              )}

              {/* Lease Selection */}
              <Field>
                <FieldLabel>Select Active Lease</FieldLabel>
                <Select
                  items={leases.map((l) => ({
                    label: `${l.tenantName} — ${l.roomName} (${l.propertyName})`,
                    value: l.id,
                  }))}
                  value={selectedLeaseId}
                  onValueChange={(val) =>
                    handleLeaseChange(val ? String(val) : '')
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="-- Choose Lease --" />
                  </SelectTrigger>
                  <SelectPopup>
                    {leases.map((l) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.tenantName} — {l.roomName} ({l.propertyName})
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                {/* Period */}
                <Field>
                  <FieldLabel>Billing Period (YYYY-MM)</FieldLabel>
                  <Input
                    type="text"
                    required
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    placeholder="2026-05"
                  />
                </Field>

                {/* Due Date */}
                <Field>
                  <FieldLabel>Due Date</FieldLabel>
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    placeholder="Select due date"
                  />
                </Field>
              </div>

              {/* Line Items */}
              <div className="flex flex-col gap-2 pt-2">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium">
                    Invoice Line Items
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={addLineItem}
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add Item
                  </Button>
                </div>

                <div className="flex flex-col gap-3">
                  {lineItems.map((item, index) => (
                    <div
                      key={index}
                      className="flex flex-col sm:flex-row gap-2.5 sm:items-center p-3 sm:p-0 rounded-2xl sm:rounded-none border sm:border-0 border-border/60 bg-muted/20 sm:bg-transparent"
                    >
                      <Input
                        type="text"
                        required
                        placeholder="Description (e.g. Rent, Electricity)"
                        value={item.description}
                        onChange={(e) =>
                          updateLineItem(index, 'description', e.target.value)
                        }
                        className="flex-1 w-full"
                      />
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <Input
                          type="number"
                          required
                          min="1"
                          placeholder="NPR"
                          value={item.amountNpr || ''}
                          onChange={(e) =>
                            updateLineItem(
                              index,
                              'amountNpr',
                              parseFloat(e.target.value) || 0,
                            )
                          }
                          className="w-32 sm:w-28"
                        />
                        <Select
                          items={[
                            { label: 'Rent', value: 'rent' },
                            { label: 'Utility', value: 'utility' },
                            { label: 'Adjustment', value: 'adjustment' },
                          ]}
                          value={item.kind}
                          onValueChange={(val) =>
                            updateLineItem(
                              index,
                              'kind',
                              val ? String(val) : 'rent',
                            )
                          }
                        >
                          <SelectTrigger className="flex-1 sm:w-32">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectPopup>
                            <SelectItem value="rent">Rent</SelectItem>
                            <SelectItem value="utility">Utility</SelectItem>
                            <SelectItem value="adjustment">
                              Adjustment
                            </SelectItem>
                          </SelectPopup>
                        </Select>
                        {lineItems.length > 1 && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label="Remove item"
                            onClick={() => removeLineItem(index)}
                            className="text-destructive hover:text-destructive shrink-0"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </DialogPanel>

            <DialogFooter>
              <DialogClose
                render={
                  <Button variant="ghost" type="button">
                    Cancel
                  </Button>
                }
              />
              <Button type="submit" loading={formSubmitting}>
                <Receipt className="size-4" aria-hidden="true" />
                Raise Invoice
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
