import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '#/components/AuthLayout'
import { CheckEmail } from '#/components/CheckEmail'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { authClient } from '#/lib/auth-client'
import { acceptInviteFn, getInviteFn } from '#/server/portal.functions'

export const Route = createFileRoute('/invite/$token')({
  loader: ({ params }) => getInviteFn({ data: { token: params.token } }),
  // The address contains the secret, so keep it out of referrers and search results.
  head: () => ({
    meta: [
      { name: 'referrer', content: 'no-referrer' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  component: InvitePage,
})

function InvitePage() {
  const invite = Route.useLoaderData()
  const { token } = Route.useParams()
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [confirmEmail, setConfirmEmail] = useState(false)

  if (invite && confirmEmail) {
    return (
      <CheckEmail
        description={`Your login is ready. Open the link we sent to ${invite.email} to confirm your email, then sign in.`}
      />
    )
  }

  if (!invite) {
    return (
      <AuthLayout
        title="This link no longer works"
        description="It has expired or was already used. If you have set up your login, sign in. Otherwise, ask your landlord for a new link."
        shaking={false}
      >
        <Button
          size="lg"
          className="w-full"
          onClick={() => router.navigate({ to: '/login' })}
        >
          Go to Sign In
        </Button>
      </AuthLayout>
    )
  }

  const { email, hasAccount, landlordName, signedInAs, tenantName } = invite
  const signedIn = signedInAs?.toLowerCase() === email
  const wrongAccount = signedInAs !== null && !signedIn

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      if (wrongAccount) {
        await authClient.signOut()
        await router.invalidate()
        return
      }
      if (!signedIn && hasAccount) {
        const res = await authClient.signIn.email({ email, password })
        if (res.error?.code === 'EMAIL_NOT_VERIFIED') {
          throw new Error(
            `Confirm your email first. Open the link we sent to ${email}, then come back to this page.`,
          )
        }
        if (res.error) {
          throw new Error(res.error.message || 'Invalid email or password')
        }
      }
      const accepted = await acceptInviteFn({
        data: {
          token,
          password: signedIn || hasAccount ? undefined : password,
        },
      })
      if (accepted.confirmEmail) {
        setConfirmEmail(true)
        return
      }
      // A full page load picks up the new session everywhere.
      window.location.assign('/portal')
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title={`Welcome, ${tenantName}`}
      description={
        wrongAccount
          ? `This invite is for ${email}, but you are signed in as ${signedInAs}. Sign out to continue.`
          : `${landlordName} invited you to see your rent invoices and payments online.`
      }
      shaking={false}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {error && (
          <Alert variant="error">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        {signedInAs === null && (
          <>
            <Field>
              <FieldLabel>Email Address</FieldLabel>
              <Input
                type="email"
                readOnly
                value={email}
                autoComplete="username"
              />
            </Field>
            <Field>
              <FieldLabel>
                {hasAccount ? 'Your Password' : 'Choose a Password'}
              </FieldLabel>
              <Input
                type="password"
                required
                minLength={hasAccount ? undefined : 8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={hasAccount ? 'current-password' : 'new-password'}
              />
              <p className="text-xs text-muted-foreground">
                {hasAccount ? (
                  <>
                    You already have a login with this email.{' '}
                    <Link
                      to="/forgot-password"
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </>
                ) : (
                  'At least 8 characters.'
                )}
              </p>
            </Field>
          </>
        )}
        <Button type="submit" size="lg" className="w-full" loading={submitting}>
          {wrongAccount ? 'Sign Out' : 'Open My Portal'}
        </Button>
      </form>
    </AuthLayout>
  )
}
