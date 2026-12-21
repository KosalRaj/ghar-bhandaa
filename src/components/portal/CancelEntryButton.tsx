import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { AlertCircle, X } from 'lucide-react'
import { cancelInvoiceChargeFn } from '#/server/invoices.functions'
import { cancelPaymentFn } from '#/server/payments.functions'
import { formatNpr } from '#/lib/money'
import { Alert, AlertDescription } from '#/components/ui/alert'
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '#/components/ui/alert-dialog'
import { Button } from '#/components/ui/button'
import { toastManager } from '#/components/ui/toast'

/** Cancels a charge or payment that was entered by mistake. */
export function CancelEntryButton({
  type,
  id,
  name,
  amount,
}: {
  type: 'charge' | 'payment'
  id: string
  name: string
  amount: number
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isCharge = type === 'charge'
  const noun = isCharge ? 'Charge' : 'Payment'

  const handleConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      if (isCharge) {
        await cancelInvoiceChargeFn({ data: { chargeId: id } })
      } else {
        await cancelPaymentFn({ data: { paymentId: id } })
      }
      setOpen(false)
      toastManager.add({
        type: 'success',
        title: `${noun} Cancelled`,
        description: `${name}: ${formatNpr(amount)}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || `Failed to cancel the ${type}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Cancel ${type}: ${name}`}
        title={`Cancel ${type}`}
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        <X aria-hidden="true" />
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogPopup className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel {noun}</AlertDialogTitle>
            <AlertDialogDescription>
              {isCharge
                ? `${name} (${formatNpr(amount)}) will be taken off the invoice total.`
                : `This payment of ${formatNpr(amount)} will no longer count, and the tenant will owe it again. No money is refunded.`}{' '}
              It stays visible, marked as cancelled. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && (
            <div className="px-6 pb-4">
              <Alert variant="error">
                <AlertCircle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogClose
              render={
                <Button variant="ghost" type="button">
                  Keep {noun}
                </Button>
              }
            />
            <Button
              variant="destructive"
              loading={submitting}
              onClick={handleConfirm}
            >
              Cancel {noun}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  )
}
