import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { AlertCircle, Copy, KeyRound } from 'lucide-react'
import {
  createTenantInviteFn,
  removeTenantAccessFn,
} from '#/server/tenants.functions'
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

/** Lets a landlord invite a tenant to the portal, or remove their access. */
export function PortalAccessDialog({
  tenant,
}: {
  tenant: { id: string; name: string; email: string; userId: string | null }
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const hasAccess = Boolean(tenant.userId)

  const run = async (action: () => Promise<void>) => {
    setError(null)
    setSubmitting(true)
    try {
      await action()
    } catch (err: any) {
      setError(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleInvite = () =>
    run(async () => {
      const token = await createTenantInviteFn({
        data: { tenantId: tenant.id },
      })
      setLink(`${window.location.origin}/invite/${token}`)
    })

  const handleRemove = () =>
    run(async () => {
      await removeTenantAccessFn({ data: { tenantId: tenant.id } })
      setOpen(false)
      toastManager.add({
        type: 'success',
        title: 'Access Removed',
        description: `${tenant.name} can no longer open the portal.`,
      })
      router.invalidate()
    })

  const handleCopy = () =>
    run(async () => {
      await navigator.clipboard.writeText(link ?? '')
      toastManager.add({ type: 'success', title: 'Link Copied' })
    })

  const description = hasAccess
    ? `${tenant.name} can sign in and see their invoices and payments. If you remove access, you can invite them again later.`
    : link
      ? `Send this link to ${tenant.name} only. Anyone who has it can open their invoices. It works once and expires in 7 days.`
      : `Create a link that lets ${tenant.name} sign in as ${tenant.email} and see their invoices and payments. Any earlier link stops working.`

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Portal access for ${tenant.name}`}
        onClick={() => {
          setLink(null)
          setError(null)
          setOpen(true)
        }}
      >
        <KeyRound aria-hidden="true" />
        <span className="max-sm:hidden">{hasAccess ? 'Access' : 'Invite'}</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogPopup className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Portal Access</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {(error || link) && (
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              {link && (
                <Field>
                  <FieldLabel>Invite Link</FieldLabel>
                  <Input
                    readOnly
                    value={link}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </Field>
              )}
            </DialogPanel>
          )}

          <DialogFooter>
            <DialogClose
              render={
                <Button variant="ghost" type="button">
                  Close
                </Button>
              }
            />
            {hasAccess ? (
              <Button
                variant="destructive"
                loading={submitting}
                onClick={handleRemove}
              >
                Remove Access
              </Button>
            ) : link ? (
              <Button loading={submitting} onClick={handleCopy}>
                <Copy aria-hidden="true" />
                Copy Link
              </Button>
            ) : (
              <Button loading={submitting} onClick={handleInvite}>
                Create Invite Link
              </Button>
            )}
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </>
  )
}
