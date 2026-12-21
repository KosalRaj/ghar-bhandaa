import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
} from '@tanstack/react-router'
import PortalShell from '#/components/portal/PortalShell'
import { checkLandlordAuth } from '#/server/auth.functions'
import { getSidebarOpen } from '#/server/ui.functions'

export const Route = createFileRoute('/_authed')({
  beforeLoad: async () => {
    const authStatus = await checkLandlordAuth()
    if (!authStatus.authenticated) {
      throw redirect({
        // Signed in but not a landlord: most likely a tenant.
        to: authStatus.reason === 'not_landlord' ? '/portal' : '/login',
      })
    }
    return authStatus
  },
  // Only the first render needs this; the sidebar owns its state afterwards.
  loader: async () => ({ sidebarOpen: await getSidebarOpen() }),
  staleTime: Infinity,
  component: AuthedLayout,
})

function AuthedLayout() {
  const { sidebarOpen } = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const pathname = useLocation({ select: (location) => location.pathname })

  return (
    <PortalShell pathname={pathname} defaultOpen={sidebarOpen} user={user}>
      <Outlet />
    </PortalShell>
  )
}
