import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { getInvoiceDetails } from '#/server/invoices.functions'
import { recordPaymentFn } from '#/server/payments.functions'
import { markCancelled } from '#/lib/cancellations'
import { formatNpr } from '#/lib/money'
import { formatDateInKathmandu, getTodayInKathmandu } from '#/lib/dates'
import { cn } from '#/lib/utils'
import { Card, CardHeader, CardPanel, CardTitle } from '#/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { CancelEntryButton } from '#/components/portal/CancelEntryButton'
import { AddChargeDialog } from '#/components/portal/AddChargeDialog'
import { VerifyTransferActions } from '#/components/portal/VerifyTransferActions'
import { StatusBadge } from '#/components/portal/registry'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Separator } from '#/components/ui/separator'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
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
import { Alert, AlertDescription } from '#/components/ui/alert'
import { DatePicker } from '#/components/ui/date-picker'
import { toastManager } from '#/components/ui/toast'
import { ArrowLeft, Banknote, AlertCircle, Receipt, User } from 'lucide-react'

export const Route = createFileRoute('/_authed/invoices/$invoiceId')({
  loader: async ({ params }) => {
    return await getInvoiceDetails({ data: { id: params.invoiceId } })
  },
  component: InvoiceDetailsPage,
})

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank transfer' },
] as const

type PaymentMethod = (typeof PAYMENT_METHODS)[number]['value']

function InvoiceDetailsPage() {
  const { invoice, tenant, lease, room, property, lineItems, payments } =
    Route.useLoaderData()
  const router = useRouter()

  // Payment form states
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [amountNpr, setAmountNpr] = useState(0)
  const [method, setMethod] = useState<PaymentMethod>('cash')
  const [bankRef, setBankRef] = useState('')
  const [paymentDate, setPaymentDate] = useState(() => getTodayInKathmandu())
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [isShaking, setIsShaking] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [lastRecordedPaymentPaisa, setLastRecordedPaymentPaisa] = useState<
    number | null
  >(null)

  // Calculations
  // Transfers awaiting verification do not count until they are confirmed.
  const totalPaidPaisa = payments
    .filter((p) => p.status === 'confirmed')
    .reduce((acc, p) => acc + p.amount, 0)
  const remainingPaisa = Math.max(0, invoice.amount - totalPaidPaisa)
  const remainingNpr = remainingPaisa / 100
  const pendingPaisa = payments
    .filter((p) => p.status === 'pending_verification')
    .reduce((acc, p) => acc + p.amount, 0)

  const triggerShake = () => {
    setIsShaking(false)
    requestAnimationFrame(() => {
      setIsShaking(true)
    })
  }

  const handleOpenPaymentModal = () => {
    setAmountNpr(remainingNpr)
    setMethod('cash')
    setBankRef('')
    setPaymentDate(getTodayInKathmandu())
    setError(null)
    setIsShaking(false)
    setShowPaymentModal(true)
  }

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (amountNpr <= 0) {
      setError('Payment amount must be greater than 0')
      triggerShake()
      return
    }

    if (amountNpr > remainingNpr) {
      setError(
        `Payment cannot exceed the remaining balance of ${formatNpr(remainingPaisa)}`,
      )
      triggerShake()
      return
    }

    setSubmitting(true)

    try {
      await recordPaymentFn({
        data: {
          invoiceId: invoice.id,
          amountNpr,
          method,
          bankRef: method === 'bank_transfer' ? bankRef : undefined,
          confirmedAt: paymentDate,
        },
      })
      setLastRecordedPaymentPaisa(Math.round(amountNpr * 100))
      setShowPaymentModal(false)
      setShowSuccessModal(true)
      toastManager.add({
        type: 'success',
        title: 'Payment Recorded',
        description: `Successfully registered payment of ${formatNpr(amountNpr * 100)}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to record payment')
      triggerShake()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Back link */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={
            <Link to="/dashboard">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to Dashboard
            </Link>
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left column: Invoice Details & Items */}
        <div className="lg:col-span-2 flex min-w-0 flex-col gap-6">
          {/* Invoice Summary Card */}
          <Card className="p-6 md:p-8">
            <div className="flex flex-wrap justify-between items-start gap-4 mb-6">
              <div>
                <h1 className="font-heading text-2xl font-semibold tracking-tight">
                  Invoice details
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  Billing period {invoice.period}
                </p>
                <p className="mt-1 font-mono text-xs text-muted-foreground">
                  ID: {invoice.id}
                </p>
              </div>

              <StatusBadge status={invoice.status} size="lg" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 rounded-xl border bg-muted/40 p-4 text-sm lg:grid-cols-4">
              <div>
                <span className="mb-1 block text-xs text-muted-foreground">
                  Due Date
                </span>
                <span className="font-semibold text-foreground">
                  {invoice.dueDate}
                </span>
              </div>
              <div>
                <span className="mb-1 block text-xs text-muted-foreground">
                  Total Amount
                </span>
                <span className="font-semibold text-foreground text-base">
                  {formatNpr(invoice.amount)}
                </span>
              </div>
              <div>
                <span className="mb-1 block text-xs text-muted-foreground">
                  Total Paid
                </span>
                <span className="font-semibold text-foreground text-base">
                  {formatNpr(totalPaidPaisa)}
                </span>
              </div>
              <div>
                <span className="mb-1 block text-xs text-muted-foreground">
                  Remaining Balance
                </span>
                <span className="font-semibold text-foreground text-base">
                  {formatNpr(remainingPaisa)}
                </span>
              </div>
            </div>

            {/* Pay Action Button */}
            {invoice.status !== 'paid' && (
              <div className="mt-6">
                <Button onClick={handleOpenPaymentModal}>
                  <Banknote className="size-4" aria-hidden="true" />
                  Record Payment
                </Button>
              </div>
            )}
          </Card>

          {/* Line Items Card */}
          <Card className="p-6 md:p-8">
            <CardHeader className="flex flex-row items-center justify-between p-0 pb-4">
              <CardTitle className="text-lg">Itemized charges</CardTitle>
              <AddChargeDialog invoiceId={invoice.id} />
            </CardHeader>
            <CardPanel className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Description</TableHead>
                    <TableHead className="hidden sm:table-cell">Type</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-8 px-0">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {markCancelled(lineItems).map((item) => (
                    <TableRow
                      key={item.id}
                      className={cn(item.cancelled && 'text-muted-foreground')}
                    >
                      <TableCell className="font-medium whitespace-normal">
                        <span className={cn(item.cancelled && 'line-through')}>
                          {item.description}
                        </span>
                        {item.cancelled && (
                          <span className="block text-xs font-normal">
                            Cancelled
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <Badge variant="outline" className="capitalize text-xs">
                          {item.kind}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right font-semibold',
                          item.cancelled && 'line-through',
                        )}
                      >
                        {formatNpr(item.amount)}
                      </TableCell>
                      <TableCell className="w-8 px-0 text-right">
                        {!item.cancelled && (
                          <CancelEntryButton
                            type="charge"
                            id={item.id}
                            name={item.description}
                            amount={item.amount}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="font-semibold border-t-2">
                    <TableCell>Grand Total:</TableCell>
                    <TableCell className="hidden sm:table-cell" />
                    <TableCell className="text-right text-foreground text-base">
                      {formatNpr(invoice.amount)}
                    </TableCell>
                    <TableCell className="w-8 px-0" />
                  </TableRow>
                </TableBody>
              </Table>
            </CardPanel>
          </Card>
        </div>

        {/* Right column: Tenant & Payments history */}
        <div className="flex min-w-0 flex-col gap-6">
          {/* Tenant Card */}
          <Card className="p-6">
            <CardTitle className="mb-4 flex text-base items-center gap-2">
              <User
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              {tenant?.name}
            </CardTitle>
            <div className="text-sm text-muted-foreground space-y-2">
              <div>
                <span className="block text-xs text-muted-foreground">
                  Email
                </span>
                <span>{tenant?.email}</span>
              </div>
              {tenant?.phone && (
                <div>
                  <span className="block text-xs text-muted-foreground">
                    Phone
                  </span>
                  <span>{tenant.phone}</span>
                </div>
              )}
              {room && (
                <>
                  <Separator className="my-3" />
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <strong className="text-foreground">Room:</strong>{' '}
                      {room.name}
                    </div>
                    <div>
                      <strong className="text-foreground">Property:</strong>{' '}
                      {property?.name}
                    </div>
                    <div>
                      <strong className="text-foreground">Billing Day:</strong>{' '}
                      {lease?.billingDay} of each month
                    </div>
                  </div>
                </>
              )}
            </div>
          </Card>

          {/* Payments History Ledger Card */}
          <Card className="p-6">
            <CardTitle className="mb-4 flex text-base items-center gap-2">
              <Receipt
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
              Payment history
            </CardTitle>
            <div className="flex flex-col gap-3">
              {payments.length > 0 ? (
                markCancelled(payments).map((p) => (
                  <div
                    key={p.id}
                    className="flex justify-between items-start gap-3 text-xs border-b pb-3 last:border-0"
                  >
                    <div>
                      <div className="font-semibold capitalize flex items-center gap-1.5">
                        {p.method.replaceAll('_', ' ')}
                      </div>
                      <div className="text-muted-foreground mt-1">
                        {p.confirmedAt
                          ? `Confirmed ${formatDateInKathmandu(p.confirmedAt)}`
                          : `Received ${formatDateInKathmandu(p.createdAt)}`}
                      </div>
                      {(p.gatewayRef || p.bankRef) && (
                        <div className="text-muted-foreground mt-0.5">
                          Ref: {p.gatewayRef || p.bankRef}
                        </div>
                      )}
                      {p.rejectionReason && (
                        <div className="mt-0.5">
                          Reason: {p.rejectionReason}
                        </div>
                      )}
                      {p.status === 'pending_verification' && (
                        <div className="mt-3">
                          <VerifyTransferActions
                            payment={p}
                            tenantName={tenant?.name ?? 'the tenant'}
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-start gap-1">
                      <div className="text-right">
                        <div
                          className={cn(
                            'font-semibold text-sm',
                            p.cancelled
                              ? 'text-muted-foreground line-through'
                              : 'text-foreground',
                          )}
                        >
                          {formatNpr(p.amount)}
                        </div>
                        <StatusBadge
                          status={p.cancelled ? 'cancelled' : p.status}
                        />
                      </div>
                      {p.status === 'confirmed' &&
                        !p.cancelled &&
                        (p.method === 'cash' ||
                          p.method === 'bank_transfer') && (
                          <CancelEntryButton
                            type="payment"
                            id={p.id}
                            name={
                              p.method === 'cash' ? 'Cash' : 'Bank transfer'
                            }
                            amount={p.amount}
                          />
                        )}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-6 text-sm text-muted-foreground">
                  No payment records registered for this invoice.
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Record Payment Modal */}
      <Dialog open={showPaymentModal} onOpenChange={setShowPaymentModal}>
        <DialogPopup className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
            <DialogDescription>
              Record money you have already received from the tenant.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePaymentSubmit} className="contents">
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {pendingPaisa > 0 && (
                <Alert variant="warning">
                  <AlertCircle />
                  <AlertDescription>
                    {formatNpr(pendingPaisa)} is already waiting for you to
                    verify. If this is the same payment, approve it under
                    Payment history instead.
                  </AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel>Payment Method</FieldLabel>
                <Select
                  items={PAYMENT_METHODS}
                  value={method}
                  onValueChange={(value) => setMethod(value as PaymentMethod)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectPopup>
                    {PAYMENT_METHODS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectPopup>
                </Select>
              </Field>

              {method === 'bank_transfer' && (
                <Field>
                  <FieldLabel>Reference Number (optional)</FieldLabel>
                  <Input
                    type="text"
                    maxLength={100}
                    value={bankRef}
                    onChange={(e) => setBankRef(e.target.value)}
                  />
                </Field>
              )}

              <Field>
                <FieldLabel>Amount Received (NPR)</FieldLabel>
                <div
                  className={cn(
                    'w-full transition-transform',
                    isShaking && 't-input-shake',
                  )}
                  onAnimationEnd={() => setIsShaking(false)}
                >
                  <Input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    max={remainingNpr}
                    value={amountNpr || ''}
                    onChange={(e) => {
                      setIsShaking(false)
                      setAmountNpr(parseFloat(e.target.value) || 0)
                    }}
                    className={cn(
                      isShaking &&
                        'border-destructive focus-visible:ring-destructive',
                    )}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Maximum allowable: {formatNpr(remainingPaisa)}
                </p>
              </Field>

              <Field>
                <FieldLabel>Payment Date</FieldLabel>
                <DatePicker
                  value={paymentDate}
                  onChange={setPaymentDate}
                  placeholder="Select payment date"
                />
              </Field>
            </DialogPanel>

            <DialogFooter>
              <DialogClose
                render={
                  <Button variant="ghost" type="button">
                    Cancel
                  </Button>
                }
              />
              <Button type="submit" loading={submitting}>
                <Banknote className="size-4" aria-hidden="true" />
                Record Payment
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>

      {/* Celebratory Payment Success Modal */}
      <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
        <DialogPopup className="sm:max-w-md text-center p-8">
          <div className="flex flex-col items-center justify-center gap-4 py-2">
            <span
              className="t-success-check"
              data-state="in"
              aria-label="Payment successful animation"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="size-16 text-emerald-500 stroke-emerald-500"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 13l4 4L19 7" pathLength={20} />
              </svg>
            </span>

            <div>
              <DialogTitle className="display-title text-2xl font-semibold">
                Payment Recorded!
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground mt-1.5">
                {lastRecordedPaymentPaisa !== null
                  ? `Successfully collected ${formatNpr(lastRecordedPaymentPaisa)} ${method === 'cash' ? 'in cash' : 'by bank transfer'}.`
                  : 'Payment registered and ledger updated.'}
              </DialogDescription>
            </div>

            <Button
              onClick={() => setShowSuccessModal(false)}
              className="px-8 mt-2"
            >
              Done
            </Button>
          </div>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
