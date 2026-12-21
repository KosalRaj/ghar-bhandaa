import { createFileRoute } from '@tanstack/react-router'
import { ForgotPasswordPage } from '#/components/views/ForgotPasswordPage'

export const Route = createFileRoute('/forgot-password')({
  component: ForgotPasswordPage,
})
