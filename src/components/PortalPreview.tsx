import {
  Building2,
  DoorOpen,
  FileSignature,
  LayoutDashboard,
  Users,
} from 'lucide-react'
import { StatusBadge } from '#/components/portal/registry'
import { formatNpr } from '#/lib/money'
import { cn } from '#/lib/utils'

const NAV = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Properties', icon: Building2 },
  { label: 'Rooms', icon: DoorOpen },
  { label: 'Tenants', icon: Users },
  { label: 'Leases', icon: FileSignature },
]

/** Sample invoices, in paisa. */
const INVOICES = [
  {
    tenant: 'Bikash Rai',
    room: 'Flat 2B',
    amount: 2285000,
    paid: 2285000,
    status: 'paid',
  },
  {
    tenant: 'Sita Sharma',
    room: 'Room 101',
    amount: 1285000,
    paid: 600000,
    status: 'partial',
  },
  {
    tenant: 'Maya Gurung',
    room: 'Flat 1A',
    amount: 2585000,
    paid: 0,
    status: 'unpaid',
  },
  {
    tenant: 'Ram Thapa',
    room: 'Room 201',
    amount: 1585000,
    paid: 0,
    status: 'overdue',
  },
]

const billed = INVOICES.reduce((sum, invoice) => sum + invoice.amount, 0)
const collected = INVOICES.reduce((sum, invoice) => sum + invoice.paid, 0)
const rate = Math.round((collected / billed) * 100)

const STATS = [
  { label: 'Collected', value: formatNpr(collected) },
  { label: 'Outstanding', value: formatNpr(billed - collected) },
  { label: 'Overdue', value: '1 invoice' },
]

/** Static picture of the landlord dashboard, filled with sample data. */
export function PortalPreview({ className }: { className?: string }) {
  return (
    <div
      role="img"
      aria-label="Landlord dashboard with sample data: rent collected, rent outstanding, and invoice statuses by tenant"
      className={cn(
        '@container overflow-hidden rounded-2xl border bg-background text-left shadow-xl/5 select-none',
        className,
      )}
    >
      <div className="flex">
        <div className="hidden w-44 shrink-0 flex-col gap-1 border-e bg-sidebar p-3 text-xs text-sidebar-foreground @3xl:flex">
          {NAV.map(({ label, icon: Icon }, index) => (
            <div
              key={label}
              className={cn(
                'flex items-center gap-2 rounded-lg px-2 py-2',
                index === 0 && 'bg-sidebar-accent font-medium',
              )}
            >
              <Icon className="size-3.5 opacity-80" />
              {label}
            </div>
          ))}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Rent collection</span>
            <span className="text-xs text-muted-foreground">Sample data</span>
          </div>

          <div className="grid grid-cols-2 gap-3 @md:grid-cols-3">
            {STATS.map((stat, index) => (
              <div
                key={stat.label}
                className={cn(
                  'rounded-xl border bg-card p-3',
                  index === 2 && 'hidden @md:block',
                )}
              >
                <div className="text-xs text-muted-foreground">
                  {stat.label}
                </div>
                <div className="mt-1 truncate text-sm font-semibold tabular-nums">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>

          <div>
            <div className="mb-2 flex justify-between text-xs">
              <span className="font-medium">Collection rate</span>
              <span className="text-muted-foreground tabular-nums">
                {rate}%
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${rate}%` }}
              />
            </div>
          </div>

          <div className="divide-y rounded-xl border bg-card text-xs">
            {INVOICES.map((invoice) => (
              <div
                key={invoice.tenant}
                className="flex items-center justify-between gap-3 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{invoice.tenant}</div>
                  <div className="truncate text-muted-foreground">
                    {invoice.room}
                  </div>
                </div>
                <span className="font-medium tabular-nums">
                  {formatNpr(invoice.amount)}
                </span>
                <span className="flex w-20 justify-end">
                  <StatusBadge status={invoice.status} />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
