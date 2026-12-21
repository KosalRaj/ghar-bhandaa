import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { AlertCircle, Landmark } from 'lucide-react'
import { submitTransferFn } from '#/server/portal.functions'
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
import { toastManager } from '#/components/ui/toast'

/** Lets a tenant report a bank transfer they have already made. */
export function SubmitTransferDialog({
  invoiceId,
  landlordName,
  maxPaisa,
}: {
  invoiceId: string
  landlordName: string
  /** Balance not yet covered by confirmed or pending payments. */
  maxPaisa: number
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [amountNpr, setAmountNpr] = useState(0)
  const [bankRef, setBankRef] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleOpen = () => {
    setAmountNpr(maxPaisa / 100)
    setBankRef('')
    setError(null)
    setOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await submitTransferFn({ data: { invoiceId, amountNpr, bankRef } })
      setOpen(false)
      toastManager.add({
        type: 'success',
        title: 'Transfer Submitted',
        description: `${landlordName} still needs to confirm it.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to submit the transfer')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button onClick={handleOpen}>
        <Landmark aria-hidden="true" />
        Report Bank Transfer
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Report Bank Transfer</DialogTitle>
            <DialogDescription>
              Send the money from your bank first, then enter the details here.
              This form does not move any money.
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
                <FieldLabel>Amount Sent (NPR)</FieldLabel>
                <Input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  max={maxPaisa / 100}
                  value={amountNpr || ''}
                  onChange={(e) =>
                    setAmountNpr(parseFloat(e.target.value) || 0)
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Up to {formatNpr(maxPaisa)}
                </p>
              </Field>
              <Field>
                <FieldLabel>Reference Number</FieldLabel>
                <Input
                  type="text"
                  required
                  maxLength={100}
                  value={bankRef}
                  onChange={(e) => setBankRef(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  From your bank's receipt or app.
                </p>
              </Field>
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
                Submit
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </>
  )
}
