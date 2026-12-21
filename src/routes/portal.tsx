import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { TenantShell } from '#/components/portal/TenantShell'
import { checkTenantAuth } from '#/server/portal.functions'

export const Route = createFileRoute('/portal')({
  beforeLoad: async () => {
    const auth = await checkTenantAuth()
    if (!auth.authenticated) {
      throw redirect({ to: auth.reason === 'not_tenant' ? '/' : '/login' })
    }
    return { user: auth.user }
  },
  component: PortalLayout,
})

function PortalLayout() {
  const { user } = Route.useRouteContext()
  return (
    <TenantShell userName={user.name}>
      <Outlet />
    </TenantShell>
  )
}
