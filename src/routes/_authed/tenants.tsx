import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  getTenants,
  createTenant,
  updateTenant,
} from '#/server/tenants.functions'
import { PortalAccessDialog } from '#/components/portal/PortalAccessDialog'
import {
  PageHeader,
  RegistryFrame,
  useRegistry,
} from '#/components/portal/registry'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import { Avatar, AvatarFallback } from '#/components/ui/avatar'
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
import { Textarea } from '#/components/ui/textarea'
import { Alert, AlertDescription } from '#/components/ui/alert'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { toastManager } from '#/components/ui/toast'
import { AlertCircle, Pencil, Plus, Users } from 'lucide-react'

export const Route = createFileRoute('/_authed/tenants')({
  loader: async () => {
    return await getTenants()
  },
  component: TenantsPage,
})

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function TenantsPage() {
  const tenants = Route.useLoaderData()
  const router = useRouter()
  const registry = useRegistry(
    tenants,
    (t) => `${t.name} ${t.email} ${t.phone ?? ''} ${t.notes ?? ''}`,
  )

  // Modal / Form States
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingTenant, setEditingTenant] = useState<
    (typeof tenants)[0] | null
  >(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Submit Handler for Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      await createTenant({
        data: {
          name,
          email,
          phone: phone || null,
          notes: notes || null,
        },
      })
      resetForm()
      setShowAddModal(false)
      toastManager.add({
        type: 'success',
        title: 'Tenant Registered',
        description: `Successfully registered tenant ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to add tenant')
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Handler for Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingTenant) return
    setError(null)
    setSubmitting(true)

    try {
      await updateTenant({
        data: {
          id: editingTenant.id,
          data: {
            name,
            email,
            phone: phone || null,
            notes: notes || null,
          },
        },
      })
      resetForm()
      setEditingTenant(null)
      toastManager.add({
        type: 'success',
        title: 'Tenant Updated',
        description: `Successfully updated tenant profile for ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to update tenant')
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (tenant: (typeof tenants)[0]) => {
    setEditingTenant(tenant)
    setName(tenant.name)
    setEmail(tenant.email)
    setPhone(tenant.phone || '')
    setNotes(tenant.notes || '')
    setError(null)
  }

  const resetForm = () => {
    setName('')
    setEmail('')
    setPhone('')
    setNotes('')
    setError(null)
  }

  const cancelForm = () => {
    resetForm()
    setShowAddModal(false)
    setEditingTenant(null)
  }

  const isModalOpen = showAddModal || editingTenant !== null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tenants"
        description="Contact records for everyone renting from you."
        action={
          <Button
            onClick={() => {
              resetForm()
              setShowAddModal(true)
            }}
          >
            <Plus aria-hidden="true" />
            Add Tenant
          </Button>
        }
      />

      <RegistryFrame
        title="All tenants"
        description="Contact details and internal notes."
        searchPlaceholder="Search by name, email, or phone"
        registry={registry}
        empty={
          <Empty>
            <EmptyMedia variant="icon">
              <Users aria-hidden="true" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No Tenants Registered</EmptyTitle>
              <EmptyDescription>
                You haven't onboarded any tenants yet. Click "Add Tenant" to
                register a tenant.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                onClick={() => {
                  resetForm()
                  setShowAddModal(true)
                }}
                size="sm"
              >
                <Plus className="size-4" aria-hidden="true" />
                Register First Tenant
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>Tenant</TableHead>
              <TableHead className="max-md:hidden">Phone</TableHead>
              <TableHead className="max-lg:hidden">Notes</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {registry.rows.map((tenant) => (
              <TableRow key={tenant.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Avatar className="max-sm:hidden">
                      <AvatarFallback className="text-xs font-medium">
                        {getInitials(tenant.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-medium">{tenant.name}</div>
                      <div className="mt-1.5 text-xs text-muted-foreground">
                        {tenant.email}
                      </div>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="tabular-nums max-md:hidden">
                  {tenant.phone || '—'}
                </TableCell>
                <TableCell className="max-w-64 truncate text-muted-foreground max-lg:hidden">
                  {tenant.notes || '—'}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    <PortalAccessDialog tenant={tenant} />
                    <Button
                      variant="outline"
                      size="sm"
                      aria-label={`Edit ${tenant.name}`}
                      onClick={() => startEdit(tenant)}
                    >
                      <Pencil aria-hidden="true" />
                      Edit
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </RegistryFrame>

      {/* Add / Edit Modal */}
      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!open) cancelForm()
        }}
      >
        <DialogPopup className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingTenant ? 'Edit Tenant Profile' : 'Add Tenant'}
            </DialogTitle>
            <DialogDescription>
              {editingTenant
                ? 'Update contact details and tenant profile notes.'
                : 'Onboard a new tenant with email and phone.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={editingTenant ? handleEditSubmit : handleAddSubmit}
            className="contents"
          >
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              <Field>
                <FieldLabel>Full Name</FieldLabel>
                <Input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ram Bahadur"
                />
              </Field>

              <Field>
                <FieldLabel>Email Address</FieldLabel>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ram@example.com"
                />
              </Field>

              <Field>
                <FieldLabel>Phone Number</FieldLabel>
                <Input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                />
              </Field>

              <Field>
                <FieldLabel>Notes / Emergency Contacts (Optional)</FieldLabel>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Additional contact details, ID references, etc."
                  rows={3}
                />
              </Field>
            </DialogPanel>

            <DialogFooter>
              <DialogClose
                render={
                  <Button variant="ghost" type="button" onClick={cancelForm}>
                    Cancel
                  </Button>
                }
              />
              <Button type="submit" loading={submitting}>
                {editingTenant ? 'Save Changes' : 'Add Tenant'}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
