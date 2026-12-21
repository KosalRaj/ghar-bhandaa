import { Link } from '@tanstack/react-router'
import { StatusBadge } from '#/components/portal/registry'
import { markCancelled } from '#/lib/cancellations'
import { formatDateInKathmandu } from '#/lib/dates'
import { formatNpr } from '#/lib/money'
import { cn } from '#/lib/utils'

interface TenantPayment {
  id: string
  amount: number
  method: string
  status: string
  reference: string | null
  createdAt: string
  confirmedAt: string | null
  rejectionReason: string | null
  /** Set when the list spans several invoices. */
  invoiceId?: string
  period?: string
}

const METHOD_LABELS: Partial<Record<string, string>> = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  khalti: 'Khalti',
  esewa: 'eSewa',
}

/** Read-only payment history for a tenant. */
export function TenantPayments({ payments }: { payments: TenantPayment[] }) {
  const entries = markCancelled(payments)
  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">No payments yet.</p>
  }
  return (
    <ul className="divide-y">
      {entries.map((payment) => (
        <li
          key={payment.id}
          className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0"
        >
          <div className="min-w-0 text-sm">
            <div className="font-medium">
              {METHOD_LABELS[payment.method] ?? payment.method}
              {payment.invoiceId && (
                <>
                  {' for '}
                  <Link
                    to="/portal/invoices/$invoiceId"
                    params={{ invoiceId: payment.invoiceId }}
                    className="underline-offset-4 hover:underline"
                  >
                    {payment.period}
                  </Link>
                </>
              )}
            </div>
            <div className="text-xs text-muted-foreground">
              {formatDateInKathmandu(payment.confirmedAt ?? payment.createdAt)}
              {payment.reference && `, ref ${payment.reference}`}
            </div>
            {payment.rejectionReason && (
              <div className="mt-1 text-xs">
                Reason: {payment.rejectionReason}
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <span
              className={cn(
                'text-sm font-semibold tabular-nums',
                payment.cancelled && 'text-muted-foreground line-through',
              )}
            >
              {formatNpr(payment.amount)}
            </span>
            <StatusBadge
              status={payment.cancelled ? 'cancelled' : payment.status}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
