import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { AlertCircle, Plus } from 'lucide-react'
import { addInvoiceChargeFn } from '#/server/invoices.functions'
import { formatNpr } from '#/lib/money'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '#/components/ui/dialog'
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { toastManager } from '#/components/ui/toast'

const KINDS = [
  { label: 'Utility', value: 'utility' },
  { label: 'Other', value: 'adjustment' },
] as const

type ChargeKind = (typeof KINDS)[number]['value']

/** Button and form for adding a charge, such as electricity, to an invoice. */
export function AddChargeDialog({ invoiceId }: { invoiceId: string }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [description, setDescription] = useState('')
  const [amountNpr, setAmountNpr] = useState(0)
  const [kind, setKind] = useState<ChargeKind>('utility')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleOpen = () => {
    setDescription('')
    setAmountNpr(0)
    setKind('utility')
    setError(null)
    setOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await addInvoiceChargeFn({
        data: { invoiceId, description, amountNpr, kind },
      })
      setOpen(false)
      toastManager.add({
        type: 'success',
        title: 'Charge Added',
        description: `${description}: ${formatNpr(Math.round(amountNpr * 100))}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to add the charge')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={handleOpen}>
        <Plus aria-hidden="true" />
        Add Charge
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Charge</DialogTitle>
            <DialogDescription>
              Adds to the invoice total. Charges cannot be removed later.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="contents">
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel>Description</FieldLabel>
                <Input
                  type="text"
                  required
                  placeholder="Electricity (25 units)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Charge Amount (NPR)</FieldLabel>
                  <Input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amountNpr || ''}
                    onChange={(e) =>
                      setAmountNpr(parseFloat(e.target.value) || 0)
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel>Type</FieldLabel>
                  <Select
                    items={KINDS}
                    value={kind}
                    onValueChange={(value) => setKind(value as ChargeKind)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                      {KINDS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </Field>
              </div>
            </DialogPanel>

            <DialogFooter>
              <DialogClose
                render={
                  <Button variant="ghost" type="button">
                    Cancel
                  </Button>
                }
              />
              <Button type="submit" loading={submitting}>
                Add to Invoice
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </>
  )
}
