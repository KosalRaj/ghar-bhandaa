import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { PageHeader } from '#/components/portal/registry'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import { Card, CardPanel, CardTitle } from '#/components/ui/card'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { toastManager } from '#/components/ui/toast'
import { bankDetailsSchema } from '#/schemas/landlords'
import {
  getBankDetailsFn,
  updateBankDetailsFn,
} from '#/server/landlords.functions'

export const Route = createFileRoute('/_authed/settings')({
  loader: () => getBankDetailsFn(),
  component: SettingsPage,
})

const FIELDS = [
  { name: 'bankName', label: 'Bank and Branch' },
  { name: 'bankAccountName', label: 'Account Holder' },
  { name: 'bankAccountNumber', label: 'Account Number' },
] as const

function SettingsPage() {
  const saved = Route.useLoaderData()
  const router = useRouter()
  const [values, setValues] = useState({
    bankName: saved.bankName ?? '',
    bankAccountName: saved.bankAccountName ?? '',
    bankAccountNumber: saved.bankAccountNumber ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    const parsed = bankDetailsSchema.safeParse(values)
    if (!parsed.success) {
      setError(parsed.error.issues[0].message)
      return
    }

    setSubmitting(true)
    try {
      await updateBankDetailsFn({ data: parsed.data })
      toastManager.add({
        type: 'success',
        title: parsed.data.bankName
          ? 'Bank Details Saved'
          : 'Bank Details Removed',
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to save the bank details')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" description="Details your tenants see." />

      <Card className="max-w-xl">
        <CardPanel className="p-5">
          <CardTitle className="text-base">Bank account for rent</CardTitle>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">
            Tenants with portal access see this on invoices they still owe.
            Leave it empty to show nothing.
          </p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error && (
              <Alert variant="error">
                <AlertCircle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {FIELDS.map(({ name, label }) => (
              <Field key={name}>
                <FieldLabel>{label}</FieldLabel>
                <Input
                  type="text"
                  name={name}
                  maxLength={100}
                  autoComplete="off"
                  value={values[name]}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [name]: e.target.value }))
                  }
                />
              </Field>
            ))}
            <div>
              <Button type="submit" loading={submitting}>
                Save
              </Button>
            </div>
          </form>
        </CardPanel>
      </Card>
    </div>
  )
}
