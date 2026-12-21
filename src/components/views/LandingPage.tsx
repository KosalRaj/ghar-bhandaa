import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowRight,
  Building2,
  Calendar,
  Clock,
  Coins,
  LayoutDashboard,
  Receipt,
  Users,
} from 'lucide-react'
import { useHydratedSession } from '#/hooks/use-hydrated-session'
import Header from '#/components/Header'
import Footer from '#/components/Footer'
import { PortalPreview } from '#/components/PortalPreview'
import { AnimatedNumber } from '#/components/ui/animated-number'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'

const FEATURES = [
  {
    icon: Calendar,
    title: 'Automated Invoicing',
    body: 'Rent invoices are raised on the billing day of each lease and marked overdue if the due date passes.',
  },
  {
    icon: Coins,
    title: 'Integer Paisa Precision',
    body: 'Amounts are stored as whole paisa, so totals and balances never pick up rounding errors.',
  },
  {
    icon: Clock,
    title: 'Asia/Kathmandu Timezone',
    body: 'Billing days and due dates follow the local calendar at UTC+05:45, wherever the server runs.',
  },
  {
    icon: Building2,
    title: 'Multi-Property & Rooms',
    body: 'Group rooms by building, note the floor, and take a room off the market when it is not for rent.',
  },
  {
    icon: Receipt,
    title: 'Append-Only Cash Ledger',
    body: 'Each cash payment is a new entry against its invoice, and earlier entries are never overwritten.',
  },
  {
    icon: Users,
    title: 'Tenant & Lease Registry',
    body: 'Keep tenant contacts, rent, deposits, and lease dates together, including leases that have ended.',
  },
]

const STEPS = [
  {
    title: 'Add Properties & Rooms',
    body: 'Enter each building with its address, then list the rooms you rent out.',
  },
  {
    title: 'Register Tenants & Leases',
    body: 'Match a tenant to a room and set the rent, deposit, and monthly billing day.',
  },
  {
    title: 'Automate & Collect',
    body: 'Rent invoices go out each month. Record payments as they arrive and see what is still outstanding.',
  },
]

function SectionHeading({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="max-w-2xl">
      <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
        {title}
      </h2>
      <p className="mt-3 text-muted-foreground">{description}</p>
    </div>
  )
}

/** Sign-up and sign-in buttons, or a dashboard link when already signed in. */
function PrimaryActions({ signedIn }: { signedIn: boolean }) {
  if (signedIn) {
    return (
      <Button
        size="xl"
        render={
          <Link to="/dashboard">
            <LayoutDashboard aria-hidden="true" />
            Open Landlord Dashboard
          </Link>
        }
      />
    )
  }
  return (
    <>
      <Button
        size="xl"
        render={
          <Link to="/signup">
            Create Landlord Account
            <ArrowRight aria-hidden="true" />
          </Link>
        }
      />
      <Button
        size="xl"
        variant="outline"
        render={<Link to="/login">Sign In to Portal</Link>}
      />
    </>
  )
}

export function LandingPage() {
  const signedIn = Boolean(useHydratedSession()?.user)

  // Interactive Rent Calculator State
  const [roomCount, setRoomCount] = useState<number>(4)
  const [rentPerRoom, setRentPerRoom] = useState<number>(15000)
  const [utilityPerRoom, setUtilityPerRoom] = useState<number>(500)

  // Financial calculations using exact integer paisa arithmetic
  const safeRoomCount = Math.max(1, isNaN(roomCount) ? 1 : roomCount)
  const safeRent = Math.max(0, isNaN(rentPerRoom) ? 0 : rentPerRoom)
  const safeUtility = Math.max(0, isNaN(utilityPerRoom) ? 0 : utilityPerRoom)

  const rentPaisa = safeRent * 100
  const utilityPaisa = safeUtility * 100
  const perRoomTotalPaisa = rentPaisa + utilityPaisa

  const monthlyCollectionPaisa = safeRoomCount * perRoomTotalPaisa
  const monthlyCollectionNpr = Math.floor(monthlyCollectionPaisa / 100)
  const annualRevenueNpr = monthlyCollectionNpr * 12

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Header />

      <main className="flex-1">
        <section className="overflow-hidden border-b bg-muted/40">
          <div className="page-wrap pt-16 sm:pt-24">
            <div className="max-w-3xl">
              <h1 className="font-heading text-4xl font-semibold tracking-tight text-balance sm:text-5xl sm:leading-[1.1]">
                Effortless Room Rent Collection for Kathmandu Landlords
              </h1>
              <p className="mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg">
                Keep your properties, tenants, leases, and invoices in one
                portal. Record each payment as it comes in and always know who
                still owes rent.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <PrimaryActions signedIn={signedIn} />
              </div>
            </div>
            <PortalPreview className="mt-14 rounded-b-none border-b-0 sm:mt-16" />
          </div>
        </section>

        <section id="features" className="scroll-mt-14 py-20 sm:py-24">
          <div className="page-wrap">
            <SectionHeading
              title="Engineered for Kathmandu Rental Realities"
              description="The records a landlord needs each month, without the paper register."
            />
            <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border bg-border sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, body }) => (
                <div key={title} className="bg-card p-6">
                  <Icon
                    className="size-5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <h3 className="mt-4 text-base font-semibold">{title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section
          id="workflow"
          className="scroll-mt-14 border-y bg-muted/40 py-20 sm:py-24"
        >
          <div className="page-wrap">
            <SectionHeading
              title="How Ghar Bhandaa Works"
              description="Set up once, then use the same routine every month."
            />
            <ol className="mt-12 grid gap-8 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="border-t border-foreground pt-5"
                >
                  <span className="text-sm text-muted-foreground">
                    Step {index + 1}
                  </span>
                  <h3 className="mt-2 text-base font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-sm text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="calculator" className="scroll-mt-14 py-20 sm:py-24">
          <div className="page-wrap">
            <SectionHeading
              title="Interactive Rent & Revenue Estimator"
              description="Enter your rooms and rates to see what a full month should bring in."
            />
            <div className="mt-12 grid overflow-hidden rounded-2xl border bg-card md:grid-cols-2">
              <div className="flex flex-col gap-5 p-6 sm:p-8">
                <Field>
                  <FieldLabel htmlFor="calc-rooms">
                    Number of Rental Rooms
                  </FieldLabel>
                  <Input
                    id="calc-rooms"
                    type="number"
                    min="1"
                    max="100"
                    value={roomCount}
                    onChange={(e) =>
                      setRoomCount(parseInt(e.target.value, 10) || 0)
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="calc-rent">
                    Average Room Rent (NPR / Month)
                  </FieldLabel>
                  <Input
                    id="calc-rent"
                    type="number"
                    step="500"
                    min="0"
                    value={rentPerRoom}
                    onChange={(e) =>
                      setRentPerRoom(parseInt(e.target.value, 10) || 0)
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="calc-utility">
                    Water / Utility Surcharge (NPR / Room)
                  </FieldLabel>
                  <Input
                    id="calc-utility"
                    type="number"
                    step="100"
                    min="0"
                    value={utilityPerRoom}
                    onChange={(e) =>
                      setUtilityPerRoom(parseInt(e.target.value, 10) || 0)
                    }
                  />
                </Field>
              </div>

              <div className="flex flex-col justify-between gap-8 border-t bg-muted/40 p-6 sm:p-8 md:border-s md:border-t-0">
                <div>
                  <div className="text-sm text-muted-foreground">
                    Projected monthly collection
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-2 text-3xl font-semibold tracking-tight sm:text-4xl">
                    <span>Rs.</span>
                    <AnimatedNumber
                      value={monthlyCollectionNpr.toLocaleString('en-US')}
                    />
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    Includes {safeRoomCount} room(s) @ Rs.{' '}
                    {(safeRent + safeUtility).toLocaleString('en-US')} each
                  </p>
                </div>

                <dl className="flex flex-col gap-3 border-t pt-5 text-sm">
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <dt className="text-muted-foreground">Annual revenue</dt>
                    <dd className="font-medium">
                      Rs.{' '}
                      <AnimatedNumber
                        value={annualRevenueNpr.toLocaleString('en-US')}
                      />
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-4">
                    <dt className="text-muted-foreground">
                      Monthly total in paisa
                    </dt>
                    <dd className="font-medium">
                      <AnimatedNumber
                        value={monthlyCollectionPaisa.toLocaleString('en-US')}
                      />
                    </dd>
                  </div>
                </dl>

                <Button
                  size="lg"
                  className="w-full"
                  render={
                    <Link to={signedIn ? '/dashboard' : '/signup'}>
                      Start Managing {safeRoomCount} Rooms
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  }
                />
              </div>
            </div>
          </div>
        </section>

        <section className="border-t bg-muted/40 py-16 sm:py-20">
          <div className="page-wrap flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <SectionHeading
              title="Ready to automate your room rent collection?"
              description="Add your first property and have this month's invoices in order today."
            />
            <div className="flex shrink-0 flex-wrap gap-3">
              <PrimaryActions signedIn={signedIn} />
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
