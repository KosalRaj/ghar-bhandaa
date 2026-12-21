import { useState } from 'react'
import { useNavigate, Link } from '@tanstack/react-router'
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
} from 'lucide-react'
import { authClient } from '#/lib/auth-client'
import { Field, FieldLabel } from '#/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#/components/ui/input-group'
import { Button } from '#/components/ui/button'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { AuthLayout } from '#/components/AuthLayout'

export type LoginNotice = 'confirmed' | 'password-changed' | 'link-expired'

const NOTICES: Record<
  LoginNotice,
  { variant: 'success' | 'warning'; text: string }
> = {
  confirmed: {
    variant: 'success',
    text: 'Your email is confirmed. Sign in to continue.',
  },
  'password-changed': {
    variant: 'success',
    text: 'Your password was changed. Sign in with the new one.',
  },
  'link-expired': {
    variant: 'warning',
    text: 'That link no longer works. Sign in and we will send you a new one.',
  },
}

export function LoginPage({ notice }: { notice?: LoginNotice }) {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [isShaking, setIsShaking] = useState(false)

  const triggerShake = () => {
    setIsShaking(false)
    requestAnimationFrame(() => {
      setIsShaking(true)
      setTimeout(() => {
        setIsShaking(false)
      }, 320)
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await authClient.signIn.email(
        {
          email,
          password,
          callbackURL: '/',
        },
        {
          onSuccess: () => {
            navigate({ to: '/' })
          },
          onError: (ctx) => {
            setError(
              ctx.error.code === 'EMAIL_NOT_VERIFIED'
                ? `Confirm your email first. Open the link we sent to ${email}.`
                : ctx.error.message || 'Invalid email or password',
            )
            triggerShake()
          },
        },
      )
    } catch {
      setError('An unexpected error occurred. Please try again.')
      triggerShake()
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout
      title="Sign in to your account"
      description="Enter your details to open your portal."
      shaking={isShaking}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {notice && !error && (
          <Alert variant={NOTICES[notice].variant}>
            {NOTICES[notice].variant === 'success' ? (
              <CheckCircle2 />
            ) : (
              <AlertCircle />
            )}
            <AlertDescription>{NOTICES[notice].text}</AlertDescription>
          </Alert>
        )}
        {error && (
          <Alert variant="error">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Field>
          <FieldLabel htmlFor="login-email">Email Address</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Mail
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ram@example.com"
              autoComplete="email"
            />
          </InputGroup>
        </Field>

        <Field>
          <div className="flex w-full items-center justify-between">
            <FieldLabel htmlFor="login-password">Password</FieldLabel>
            <Link
              to="/forgot-password"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Lock
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
            />
            <InputGroupAddon align="inline-end">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((prev) => !prev)}
                className="rounded-md text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="size-3.5" aria-hidden="true" />
                ) : (
                  <Eye className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            </InputGroupAddon>
          </InputGroup>
        </Field>

        <Button
          type="submit"
          loading={loading}
          size="lg"
          className="mt-1 w-full"
        >
          <LogIn className="size-4" />
          Sign In
        </Button>

        <div className="text-center text-sm text-muted-foreground">
          Don't have an account?{' '}
          <Link
            to="/signup"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Create a Landlord Account
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
