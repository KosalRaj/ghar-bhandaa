import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '#/components/AuthLayout'
import { CheckEmail } from '#/components/CheckEmail'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { requestPasswordReset } from '#/server/auth.functions'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await requestPasswordReset({ data: { email } })
      setSent(true)
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <CheckEmail
        description={`If ${email} has an account, we sent it a link to choose a new password. The link works for 1 hour.`}
      />
    )
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      description="Enter your email and we'll send you a link to choose a new one."
      shaking={false}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {error && (
          <Alert variant="error">
            <AlertCircle />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Field>
          <FieldLabel htmlFor="forgot-email">Email Address</FieldLabel>
          <Input
            id="forgot-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="ram@example.com"
            autoComplete="email"
          />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Send Link
        </Button>
        <Link
          to="/login"
          className="text-center text-sm font-medium underline-offset-4 hover:underline"
        >
          Back to Sign In
        </Link>
      </form>
    </AuthLayout>
  )
}
