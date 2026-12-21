import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertCircle,
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  UserPlus,
} from 'lucide-react'
import { registerLandlord } from '#/server/auth.functions'
import { Field, FieldLabel } from '#/components/ui/field'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from '#/components/ui/input-group'
import { Button } from '#/components/ui/button'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { AuthLayout } from '#/components/AuthLayout'
import { CheckEmail } from '#/components/CheckEmail'

export function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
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
      await registerLandlord({
        data: { name, email, password, phone: phone || null },
      })
      setSent(true)
    } catch (err: any) {
      setError(err?.message || 'Failed to register landlord. Please try again.')
      triggerShake()
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
    return (
      <CheckEmail
        description={`We sent a link to ${email}. Open it to confirm your email, then sign in.`}
      />
    )
  }

  return (
    <AuthLayout
      title="Create your account"
      description="Set up your landlord portal to manage rooms, leases, and rent."
      shaking={isShaking}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        {error && (
          <Alert variant="error">
            <AlertCircle className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Field>
          <FieldLabel htmlFor="signup-name">Full Name</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <User
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="signup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ram Bahadur"
              autoComplete="name"
            />
          </InputGroup>
        </Field>

        <Field>
          <FieldLabel htmlFor="signup-email">Email Address</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Mail
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="signup-email"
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
          <FieldLabel htmlFor="signup-phone">
            Phone Number (Optional)
          </FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Phone
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="signup-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              autoComplete="tel"
            />
          </InputGroup>
        </Field>

        <Field>
          <FieldLabel htmlFor="signup-password">Password</FieldLabel>
          <InputGroup>
            <InputGroupAddon align="inline-start">
              <Lock
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            </InputGroupAddon>
            <InputGroupInput
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="new-password"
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
          <p className="text-xs text-muted-foreground">
            Use at least 8 characters.
          </p>
        </Field>

        <Button
          type="submit"
          loading={loading}
          size="lg"
          className="mt-1 w-full"
        >
          <UserPlus className="size-4" />
          Sign Up
        </Button>

        <div className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-foreground underline-offset-4 hover:underline"
          >
            Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  )
}
