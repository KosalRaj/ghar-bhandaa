import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Check } from 'lucide-react'
import { BrandMark } from '#/components/BrandMark'
import { PortalPreview } from '#/components/PortalPreview'
import ThemeToggle from '#/components/ThemeToggle'
import { cn } from '#/lib/utils'

const POINTS = [
  'Itemized invoices for rent and utilities',
  'Cash payments recorded against each invoice',
  'Due dates that follow the Kathmandu calendar',
]

/** Split layout for the sign-in and sign-up pages: form first, product second. */
export function AuthLayout({
  title,
  description,
  shaking,
  children,
}: {
  title: string
  description: string
  /** Plays the error shake on the form. */
  shaking: boolean
  children: ReactNode
}) {
  return (
    <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-2">
      <div className="flex min-w-0 flex-col px-6 py-5 sm:px-10">
        <header className="flex items-center justify-between">
          <Link to="/">
            <BrandMark />
          </Link>
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center py-12">
          <div
            className={cn(
              'rise-in w-full max-w-sm',
              shaking && 't-input-shake',
            )}
          >
            <h1 className="font-heading text-2xl font-semibold tracking-tight">
              {title}
            </h1>
            <p className="mt-1.5 mb-8 text-sm text-muted-foreground">
              {description}
            </p>
            {children}
          </div>
        </main>
      </div>

      <aside className="hidden flex-col justify-center gap-10 overflow-hidden border-s bg-muted/40 p-12 lg:flex xl:p-16">
        <div className="max-w-lg">
          <h2 className="font-heading text-2xl font-semibold tracking-tight text-balance">
            Every room, lease, and rupee in one place.
          </h2>
          <ul className="mt-5 flex flex-col gap-2.5 text-sm text-muted-foreground">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-2.5">
                <Check
                  className="size-4 shrink-0 text-foreground"
                  aria-hidden="true"
                />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <PortalPreview className="max-w-2xl" />
      </aside>
    </div>
  )
}
