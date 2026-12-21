import { Link } from '@tanstack/react-router'
import { AuthLayout } from '#/components/AuthLayout'
import { Button } from '#/components/ui/button'

/** Shown after an email with a link was sent. */
export function CheckEmail({ description }: { description: string }) {
  return (
    <AuthLayout
      title="Check your email"
      description={description}
      shaking={false}
    >
      <p className="mb-6 text-sm text-muted-foreground">
        If it doesn't arrive in a few minutes, look in your spam folder.
      </p>
      <Button size="lg" className="w-full" render={<Link to="/login" />}>
        Go to Sign In
      </Button>
    </AuthLayout>
  )
}
