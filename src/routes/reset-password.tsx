import { createFileRoute } from '@tanstack/react-router'
import { ResetPasswordPage } from '#/components/views/ResetPasswordPage'

export const Route = createFileRoute('/reset-password')({
  validateSearch: (search): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  // The address contains the secret, so keep it out of referrers and search results.
  head: () => ({
    meta: [
      { name: 'referrer', content: 'no-referrer' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: function ResetPassword() {
    return <ResetPasswordPage token={Route.useSearch().token} />
  },
})
