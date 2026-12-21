import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { PageHeader, StatusBadge } from '#/components/portal/registry'
import { SubmitTransferDialog } from '#/components/portal/SubmitTransferDialog'
import { TenantPayments } from '#/components/portal/TenantPayments'
import { Button } from '#/components/ui/button'
import { Card, CardPanel, CardTitle } from '#/components/ui/card'
import { markCancelled } from '#/lib/cancellations'
import { formatNpr } from '#/lib/money'
import { cn } from '#/lib/utils'
import { getPortalInvoiceFn } from '#/server/portal.functions'

export const Route = createFileRoute('/portal/invoices/$invoiceId')({
  loader: ({ params }) =>
    getPortalInvoiceFn({ data: { id: params.invoiceId } }),
  component: PortalInvoice,
  errorComponent: InvoiceUnavailable,
})

function InvoiceUnavailable() {
  return (
    <>
      <PageHeader
        title="Invoice not available"
        description="It may belong to another account, or something went wrong while loading it."
      />
      <div>
        <Button render={<Link to="/portal">All invoices</Link>} />
      </div>
    </>
  )
}

function PortalInvoice() {
  const { invoice, lineItems, payments } = Route.useLoaderData()
  const owed = Math.max(0, invoice.amount - invoice.paid)
  const pending = payments
    .filter((payment) => payment.status === 'pending_verification')
    .reduce((sum, payment) => sum + payment.amount, 0)
  const totals = [
    { label: 'Total', value: formatNpr(invoice.amount) },
    { label: 'Paid', value: formatNpr(invoice.paid) },
    { label: 'You owe', value: formatNpr(owed) },
    { label: 'Due date', value: invoice.dueDate },
  ]

  const bankDetails = [
    { label: 'Bank', value: invoice.bankName },
    { label: 'Account holder', value: invoice.bankAccountName },
    { label: 'Account number', value: invoice.bankAccountNumber },
  ]

  return (
    <>
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={
            <Link to="/portal">
              <ArrowLeft aria-hidden="true" />
              All invoices
            </Link>
          }
        />
      </div>
      <PageHeader
        title={`Invoice for ${invoice.period}`}
        description={`${invoice.roomName}, ${invoice.propertyName}`}
        action={
          <div>
            <StatusBadge status={invoice.status} size="lg" />
          </div>
        }
      />

      <Card>
        <CardPanel className="flex flex-col gap-5 p-5">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {totals.map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {owed > pending && invoice.bankAccountNumber && (
            <div className="border-t pt-5">
              <h2 className="mb-3 text-sm font-semibold">
                Pay by bank transfer to
              </h2>
              <dl className="grid gap-3 sm:grid-cols-3">
                {bankDetails.map(({ label, value }) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-sm font-medium break-words select-all">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {pending > 0 && (
            <p className="text-sm text-muted-foreground">
              {formatNpr(pending)} is waiting for {invoice.landlordName} to
              confirm.
            </p>
          )}
          {owed > pending && (
            <div>
              <SubmitTransferDialog
                invoiceId={invoice.id}
                landlordName={invoice.landlordName}
                maxPaisa={owed - pending}
              />
            </div>
          )}
        </CardPanel>
      </Card>

      <Card>
        <CardPanel className="p-5">
          <CardTitle className="mb-3 text-base">Charges</CardTitle>
          <ul className="divide-y text-sm">
            {markCancelled(lineItems).map((item) => (
              <li
                key={item.id}
                className={cn(
                  'flex justify-between gap-4 py-3 first:pt-0 last:pb-0',
                  item.cancelled && 'text-muted-foreground',
                )}
              >
                <span>
                  <span className={cn(item.cancelled && 'line-through')}>
                    {item.description}
                  </span>
                  {item.cancelled && ' (cancelled)'}
                </span>
                <span
                  className={cn(
                    'shrink-0 font-semibold tabular-nums',
                    item.cancelled && 'line-through',
                  )}
                >
                  {formatNpr(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        </CardPanel>
      </Card>

      <Card>
        <CardPanel className="p-5">
          <CardTitle className="mb-3 text-base">Payments</CardTitle>
          <TenantPayments payments={payments} />
        </CardPanel>
      </Card>

      <p className="text-sm text-muted-foreground">
        Something wrong? Contact {invoice.landlordName}:{' '}
        {[invoice.landlordPhone, invoice.landlordEmail]
          .filter(Boolean)
          .join(', ')}
      </p>
    </>
  )
}
