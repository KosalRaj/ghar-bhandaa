import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Building2,
  DoorOpen,
  FileSignature,
  House,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
} from 'lucide-react'
import ThemeToggle from '#/components/ThemeToggle'
import { Avatar, AvatarFallback } from '#/components/ui/avatar'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '#/components/ui/breadcrumb'
import { Button } from '#/components/ui/button'
import {
  Drawer,
  DrawerDescription,
  DrawerHeader,
  DrawerPanel,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from '#/components/ui/drawer'
import { Separator } from '#/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from '#/components/ui/sidebar'
import { authClient } from '#/lib/auth-client'

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Portfolio',
    items: [
      { to: '/properties', label: 'Properties', icon: Building2 },
      { to: '/rooms', label: 'Rooms', icon: DoorOpen },
    ],
  },
  {
    label: 'Tenancy',
    items: [
      { to: '/tenants', label: 'Tenants', icon: Users },
      { to: '/leases', label: 'Leases', icon: FileSignature },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
] as const

/** Landlord portal layout: sidebar on desktop, drawer on mobile, and a top bar. */
export default function PortalShell({
  pathname = '/dashboard',
  defaultOpen = true,
  user: serverUser,
  children,
}: {
  pathname?: string
  defaultOpen?: boolean
  /** Signed-in user from the route, so the server render includes it. */
  user?: { name: string; email: string }
  children?: ReactNode
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const { data: session } = authClient.useSession()
  const user = serverUser ?? session?.user

  const handleSignOut = async () => {
    setMobileOpen(false)
    await authClient.signOut()
    await navigate({ to: '/login' })
  }

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'L'

  // Invoices have no list page of their own; they are reached from the dashboard.
  const isInvoice = pathname.startsWith('/invoices/')
  const isActive = (to: string) =>
    pathname === to || (isInvoice && to === '/dashboard')
  const currentPage = NAV_GROUPS.flatMap((group) => [...group.items]).find(
    (item) => isActive(item.to),
  )

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <Sidebar collapsible="icon">
        <SidebarHeader className="h-14 justify-center border-b">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                className="font-semibold"
                render={
                  <Link to="/dashboard">
                    <span className="-ms-1 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                      <House className="size-3.5" aria-hidden="true" />
                    </span>
                    <span>Ghar Bhandaa</span>
                  </Link>
                }
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <nav aria-label="Main">
            {NAV_GROUPS.map((group) => (
              <SidebarGroup key={group.label}>
                <SidebarGroupLabel className="text-muted-foreground">
                  {group.label}
                </SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          isActive={isActive(item.to)}
                          tooltip={item.label}
                          render={
                            <Link to={item.to}>
                              <item.icon aria-hidden="true" />
                              <span>{item.label}</span>
                            </Link>
                          }
                        />
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </nav>
        </SidebarContent>

        <SidebarFooter className="border-t">
          {user && (
            <div className="flex items-center gap-2 overflow-hidden p-1 group-data-[collapsible=icon]:p-0">
              <Avatar className="size-8">
                <AvatarFallback className="text-xs font-medium">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="truncate text-sm font-medium group-data-[collapsible=icon]:hidden">
                {user.name}
              </span>
            </div>
          )}
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Sign Out"
                onClick={handleSignOut}
              >
                <LogOut aria-hidden="true" />
                <span>Sign Out</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>

      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 md:px-6">
          <Drawer
            position="right"
            open={mobileOpen}
            onOpenChange={setMobileOpen}
          >
            <DrawerTrigger
              type="button"
              aria-label="Open mobile navigation menu"
              className="md:hidden"
              render={<Button variant="ghost" size="icon" />}
            >
              <Menu aria-hidden="true" />
            </DrawerTrigger>

            <DrawerPopup
              position="right"
              showCloseButton
              className="w-80 max-w-[85vw]"
            >
              <DrawerHeader>
                <div className="flex items-center gap-2.5">
                  <Avatar className="size-9">
                    <AvatarFallback className="text-xs font-medium">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1 text-left">
                    <DrawerTitle className="truncate text-sm font-semibold">
                      {user?.name || 'Landlord Portal'}
                    </DrawerTitle>
                    <DrawerDescription className="truncate text-xs">
                      {user?.email || 'Rental Management'}
                    </DrawerDescription>
                  </div>
                </div>
              </DrawerHeader>

              <DrawerPanel className="flex flex-col gap-4">
                <nav aria-label="Mobile" className="flex flex-col gap-4">
                  {NAV_GROUPS.map((group) => (
                    <div key={group.label} className="flex flex-col gap-1">
                      <span className="px-3 text-xs font-medium text-muted-foreground">
                        {group.label}
                      </span>
                      {group.items.map((item) => (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileOpen(false)}
                          className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-accent"
                          activeProps={{ className: 'bg-accent' }}
                        >
                          <item.icon className="size-4" aria-hidden="true" />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  ))}
                </nav>
                <Separator />
                <Button onClick={handleSignOut} variant="outline">
                  <LogOut aria-hidden="true" />
                  Sign Out
                </Button>
              </DrawerPanel>
            </DrawerPopup>
          </Drawer>

          <SidebarTrigger className="-ms-2 max-md:hidden" />
          <Separator orientation="vertical" className="my-4 me-2" />

          <Breadcrumb className="min-w-0 flex-1">
            <BreadcrumbList className="flex-nowrap">
              {isInvoice ? (
                <>
                  <BreadcrumbItem>
                    <BreadcrumbLink
                      render={<Link to="/dashboard">Dashboard</Link>}
                    />
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <BreadcrumbPage>Invoice</BreadcrumbPage>
                  </BreadcrumbItem>
                </>
              ) : (
                <BreadcrumbItem>
                  <BreadcrumbPage className="font-medium">
                    {currentPage?.label}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              )}
            </BreadcrumbList>
          </Breadcrumb>

          <ThemeToggle />
        </header>

        <div className="mx-auto w-full max-w-7xl p-4 md:p-6 lg:p-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
