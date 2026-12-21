import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { AlertCircle } from 'lucide-react'
import { verifyPaymentFn } from '#/server/payments.functions'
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
import { Field, FieldLabel } from '#/components/ui/field'
import { Input } from '#/components/ui/input'
import { toastManager } from '#/components/ui/toast'

type Decision = 'approve' | 'reject'

/** Approve and Reject buttons for a transfer awaiting verification. */
export function VerifyTransferActions({
  payment,
  tenantName,
}: {
  payment: { id: string; amount: number }
  tenantName: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  // Kept after closing, so the text does not change while the dialog fades out.
  const [decision, setDecision] = useState<Decision>('approve')
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const approving = decision === 'approve'
  const amount = formatNpr(payment.amount)

  const ask = (next: Decision) => {
    setDecision(next)
    setReason('')
    setError(null)
    setOpen(true)
  }

  const handleConfirm = async () => {
    setError(null)
    setSubmitting(true)
    try {
      await verifyPaymentFn({
        data: {
          paymentId: payment.id,
          decision,
          reason: approving ? undefined : reason,
        },
      })
      setOpen(false)
      toastManager.add({
        type: 'success',
        title: approving ? 'Transfer Approved' : 'Transfer Rejected',
        description: `${amount} from ${tenantName}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to update the transfer')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex gap-2">
      <Button variant="outline" size="xs" onClick={() => ask('reject')}>
        Reject
      </Button>
      <Button size="xs" onClick={() => ask('approve')}>
        Approve
      </Button>

      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogPopup className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {approving ? 'Approve Transfer' : 'Reject Transfer'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {approving
                ? `Check that ${amount} from ${tenantName} has reached your bank account. It will then count towards the invoice.`
                : `${amount} from ${tenantName} will not count towards the invoice, and this cannot be undone. The tenant can see it in the portal, but is not notified.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!approving && (
            <div className="px-6 pb-4">
              <Field>
                <FieldLabel>Reason for the Tenant (optional)</FieldLabel>
                <Input
                  type="text"
                  maxLength={200}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </Field>
            </div>
          )}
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
                  Cancel
                </Button>
              }
            />
            <Button
              variant={approving ? 'default' : 'destructive'}
              loading={submitting}
              onClick={handleConfirm}
            >
              {approving ? 'Approve Transfer' : 'Reject Transfer'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  )
}
