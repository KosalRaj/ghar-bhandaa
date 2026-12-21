import { createFileRoute, Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { PageHeader, StatusBadge } from '#/components/portal/registry'
import { TenantPayments } from '#/components/portal/TenantPayments'
import { Card, CardPanel, CardTitle } from '#/components/ui/card'
import { formatNpr } from '#/lib/money'
import { getPortalOverviewFn } from '#/server/portal.functions'

export const Route = createFileRoute('/portal/')({
  loader: () => getPortalOverviewFn(),
  component: PortalHome,
})

function PortalHome() {
  const { invoices, payments } = Route.useLoaderData()
  const open = invoices.filter((invoice) => invoice.amount > invoice.paid)
  const owed = open.reduce((sum, i) => sum + i.amount - i.paid, 0)
  const nextDue = open
    .map((i) => i.dueDate)
    .sort()
    .at(0)

  return (
    <>
      <PageHeader
        title="Your rent"
        description="Invoices and payments for the places you rent."
      />

      <Card>
        <CardPanel className="flex flex-col gap-1 p-5">
          <span className="text-sm text-muted-foreground">You owe</span>
          <span className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatNpr(owed)}
          </span>
          <span className="text-sm text-muted-foreground">
            {nextDue ? `Earliest due date: ${nextDue}` : 'Nothing to pay.'}
          </span>
        </CardPanel>
      </Card>

      <Card>
        <CardPanel className="p-5">
          <CardTitle className="mb-3 text-base">Invoices</CardTitle>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">No invoices yet.</p>
          ) : (
            <ul className="divide-y">
              {invoices.map((invoice) => (
                <li key={invoice.id}>
                  <Link
                    to="/portal/invoices/$invoiceId"
                    params={{ invoiceId: invoice.id }}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-accent"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">
                        {invoice.period}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {invoice.roomName}, {invoice.propertyName}. Due{' '}
                        {invoice.dueDate}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className="text-sm font-semibold tabular-nums">
                        {formatNpr(invoice.amount)}
                      </span>
                      <StatusBadge status={invoice.status} />
                    </div>
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardPanel>
      </Card>

      <Card>
        <CardPanel className="p-5">
          <CardTitle className="mb-3 text-base">Payment history</CardTitle>
          <TenantPayments payments={payments} />
        </CardPanel>
      </Card>
    </>
  )
}
