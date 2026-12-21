import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Menu,
  Sparkles,
  CheckCircle2,
  Calculator,
  LayoutDashboard,
  LogIn,
  UserPlus,
} from 'lucide-react'
import { BrandMark } from '#/components/BrandMark'
import ThemeToggle from './ThemeToggle'
import { useHydratedSession } from '#/hooks/use-hydrated-session'
import { Button } from '#/components/ui/button'
import {
  Drawer,
  DrawerTrigger,
  DrawerPopup,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerPanel,
} from '#/components/ui/drawer'

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const session = useHydratedSession()

  return (
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur-lg">
      <nav className="page-wrap flex items-center h-14 justify-between">
        <div className="flex items-center gap-6">
          <Link to="/">
            <BrandMark />
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1 lg:gap-2">
            <Link
              to="/"
              hash="features"
              className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              Features
            </Link>
            <Link
              to="/"
              hash="workflow"
              className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              Workflow
            </Link>
            <Link
              to="/"
              hash="calculator"
              className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition hover:bg-accent hover:text-foreground"
            >
              Calculator
            </Link>
          </div>
        </div>

        {/* Desktop Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          <ThemeToggle />

          {session?.user ? (
            <Button
              size="sm"
              render={
                <Link to="/dashboard">
                  <LayoutDashboard className="size-4" />
                  Dashboard
                </Link>
              }
            />
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                render={<Link to="/login">Sign In</Link>}
              />
              <Button
                size="sm"
                render={<Link to="/signup">Get Started</Link>}
              />
            </>
          )}
        </div>

        {/* Mobile Navigation Drawer Trigger */}
        <div className="flex md:hidden items-center gap-2">
          <ThemeToggle />

          <Drawer
            position="right"
            open={mobileOpen}
            onOpenChange={setMobileOpen}
          >
            <DrawerTrigger
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-lg border transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Open mobile navigation menu"
            >
              <Menu className="size-4.5" />
            </DrawerTrigger>

            <DrawerPopup
              position="right"
              showCloseButton
              className="w-80 max-w-[85vw]"
            >
              <DrawerHeader>
                <DrawerTitle className="text-base">
                  <BrandMark />
                </DrawerTitle>
                <DrawerDescription className="text-xs text-muted-foreground">
                  Automated Room Rent Collection System
                </DrawerDescription>
              </DrawerHeader>

              <DrawerPanel className="flex flex-col gap-4">
                <nav className="flex flex-col gap-1">
                  <Link
                    to="/"
                    hash="features"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent"
                  >
                    <Sparkles className="size-4 text-muted-foreground" />
                    <span>Features</span>
                  </Link>
                  <Link
                    to="/"
                    hash="workflow"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent"
                  >
                    <CheckCircle2 className="size-4 text-muted-foreground" />
                    <span>Workflow</span>
                  </Link>
                  <Link
                    to="/"
                    hash="calculator"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent"
                  >
                    <Calculator className="size-4 text-muted-foreground" />
                    <span>Rent Calculator</span>
                  </Link>
                </nav>

                <div className="my-1 h-px bg-border" />

                <div className="flex flex-col gap-2">
                  {session?.user ? (
                    <Button
                      className="w-full"
                      size="sm"
                      render={
                        <Link
                          to="/dashboard"
                          onClick={() => setMobileOpen(false)}
                        >
                          <LayoutDashboard className="size-4" />
                          Landlord Dashboard
                        </Link>
                      }
                    />
                  ) : (
                    <>
                      <Button
                        variant="outline"
                        className="w-full"
                        size="sm"
                        render={
                          <Link
                            to="/login"
                            onClick={() => setMobileOpen(false)}
                          >
                            <LogIn className="size-4" />
                            Sign In to Portal
                          </Link>
                        }
                      />
                      <Button
                        className="w-full"
                        size="sm"
                        render={
                          <Link
                            to="/signup"
                            onClick={() => setMobileOpen(false)}
                          >
                            <UserPlus className="size-4" />
                            Create Landlord Account
                          </Link>
                        }
                      />
                    </>
                  )}
                </div>
              </DrawerPanel>
            </DrawerPopup>
          </Drawer>
        </div>
      </nav>
    </header>
  )
}
