import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'
import { AuthLayout } from '#/components/AuthLayout'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { authClient } from '#/lib/auth-client'

export function ResetPasswordPage({ token }: { token?: string }) {
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(!token)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const res = await authClient.resetPassword({
        newPassword: password,
        token,
      })
      if (!res.error) {
        await navigate({
          to: '/login',
          search: { notice: 'password-changed' },
        })
      } else if (res.error.code === 'INVALID_TOKEN') {
        setExpired(true)
      } else {
        setError(res.error.message || 'Something went wrong. Please try again.')
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  if (expired) {
    return (
      <AuthLayout
        title="This link no longer works"
        description="It has expired or was already used. Ask for a new one to choose your password."
        shaking={false}
      >
        <Button
          size="lg"
          className="w-full"
          onClick={() => navigate({ to: '/forgot-password' })}
        >
          Get a New Link
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Choose a new password"
      description="You'll be signed out everywhere and can then sign in with the new password."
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
          <FieldLabel htmlFor="new-password">New Password</FieldLabel>
          <Input
            id="new-password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          <p className="text-xs text-muted-foreground">
            Use at least 8 characters.
          </p>
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          Save Password
        </Button>
      </form>
    </AuthLayout>
  )
}
