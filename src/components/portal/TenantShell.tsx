import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { LogOut } from 'lucide-react'
import { BrandMark } from '#/components/BrandMark'
import ThemeToggle from '#/components/ThemeToggle'
import { Button } from '#/components/ui/button'
import { authClient } from '#/lib/auth-client'

/** Tenant portal layout: a top bar over a single column. */
export function TenantShell({
  userName,
  children,
}: {
  userName: string
  children: ReactNode
}) {
  const handleSignOut = async () => {
    await authClient.signOut()
    // A full page load also clears invoices cached in the router.
    window.location.assign('/login')
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 md:px-6">
          <Link to="/portal" className="me-auto">
            <BrandMark />
          </Link>
          <span className="truncate text-sm text-muted-foreground max-sm:hidden">
            {userName}
          </span>
          <ThemeToggle />
          <Button variant="outline" size="sm" onClick={handleSignOut}>
            <LogOut aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-6 p-4 md:p-6 lg:py-8">
        {children}
      </main>
    </div>
  )
}
