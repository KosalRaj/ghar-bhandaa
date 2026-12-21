import { createFileRoute } from '@tanstack/react-router'
import { LoginPage } from '#/components/views/LoginPage'
import type { LoginNotice } from '#/components/views/LoginPage'

export const Route = createFileRoute('/login')({
  validateSearch: (search): { notice?: LoginNotice } => {
    // Better Auth adds `error` when an email link has expired or is wrong.
    if (search.error) return { notice: 'link-expired' }
    if (search.notice === 'confirmed') return { notice: 'confirmed' }
    if (search.notice === 'password-changed') {
      return { notice: 'password-changed' }
    }
    if (search.notice === 'link-expired') return { notice: 'link-expired' }
    return {}
  },
  component: function Login() {
    return <LoginPage notice={Route.useSearch().notice} />
  },
})
