import { Link } from '@tanstack/react-router'
import { BrandMark } from '#/components/BrandMark'
import { Clock, Coins, ShieldCheck } from 'lucide-react'

export default function Footer() {
  const year = new Date().getFullYear()

  return (
    <footer className="mt-auto border-t py-12 text-muted-foreground">
      <div className="page-wrap">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4 sm:grid-cols-2 lg:gap-12">
          {/* Brand & Mission */}
          <div className="flex flex-col gap-3 sm:col-span-2 md:col-span-1">
            <BrandMark className="text-foreground" />
            <p className="text-sm">
              Automated room rent collection and management platform built
              specifically for landlords and property owners in Nepal.
            </p>

            {/* Timezone & Currency Invariant Badges */}
            <div className="mt-2 flex flex-col gap-2">
              <div className="inline-flex w-fit items-center gap-1.5 text-xs">
                <Clock className="size-3.5 shrink-0" />
                <span>Asia/Kathmandu UTC+05:45</span>
              </div>
              <div className="inline-flex w-fit items-center gap-1.5 text-xs">
                <Coins className="size-3.5 shrink-0" />
                <span>Integer Paisa (Zero Float Drift)</span>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <div className="flex flex-col gap-3">
            <h4 className="text-sm font-medium text-foreground">Platform</h4>
            <ul className="flex flex-col gap-2 text-sm">
              <li>
                <Link
                  to="/"
                  hash="features"
                  className="transition hover:text-foreground"
                >
                  Features & Invoicing
                </Link>
              </li>
              <li>
                <Link
                  to="/"
                  hash="workflow"
                  className="transition hover:text-foreground"
                >
                  3-Step Workflow
                </Link>
              </li>
              <li>
                <Link
                  to="/"
                  hash="calculator"
                  className="transition hover:text-foreground"
                >
                  Rent Calculator Widget
                </Link>
              </li>
              <li>
                <Link
                  to="/dashboard"
                  className="transition hover:text-foreground"
                >
                  Landlord Dashboard
                </Link>
              </li>
            </ul>
          </div>

          {/* Domain Invariants & Rules */}
          <div className="flex flex-col gap-3">
            <h4 className="text-sm font-medium text-foreground">
              Financial Integrity
            </h4>
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Append-only payment ledgers</span>
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Derived invoice statuses</span>
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Exact integer arithmetic</span>
              </li>
              <li className="flex items-center gap-1.5">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>Multi-tenant landlord isolation</span>
              </li>
            </ul>
          </div>

          {/* Account & Portal */}
          <div className="flex flex-col gap-3">
            <h4 className="text-sm font-medium text-foreground">
              Landlord Portal
            </h4>
            <ul className="flex flex-col gap-2 text-sm">
              <li>
                <Link to="/login" className="transition hover:text-foreground">
                  Sign In to Portal
                </Link>
              </li>
              <li>
                <Link to="/signup" className="transition hover:text-foreground">
                  Create Landlord Account
                </Link>
              </li>
              <li>
                <span className="text-muted-foreground">
                  Kathmandu Valley Property Support
                </span>
              </li>
              <li>
                <span className="text-muted-foreground">
                  Cash & Bank Verification
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t pt-6 text-center text-xs sm:flex-row sm:text-left">
          <p className="m-0">
            &copy; {year} Ghar Bhandaa. All rights reserved.
          </p>
          <p className="m-0">Room Rent Collection & Management for Nepal</p>
        </div>
      </div>
    </footer>
  )
}
