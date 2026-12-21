import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  getProperties,
  createProperty,
  updateProperty,
} from '#/server/properties.functions'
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
import { formatDateInKathmandu } from '#/lib/dates'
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
import { AlertCircle, Building2, Pencil, Plus } from 'lucide-react'

export const Route = createFileRoute('/_authed/properties')({
  loader: async () => {
    return await getProperties()
  },
  component: PropertiesPage,
})

function PropertiesPage() {
  const properties = Route.useLoaderData()
  const router = useRouter()
  const registry = useRegistry(properties, (p) => `${p.name} ${p.address}`)

  // Modal / Form States
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingProperty, setEditingProperty] = useState<{
    id: string
    name: string
    address: string
  } | null>(null)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Submit Handler for Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      await createProperty({
        data: { name, address },
      })
      setName('')
      setAddress('')
      setShowAddModal(false)
      toastManager.add({
        type: 'success',
        title: 'Property Added',
        description: `Successfully added ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to add property')
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Handler for Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingProperty) return
    setError(null)
    setSubmitting(true)

    try {
      await updateProperty({
        data: {
          id: editingProperty.id,
          data: { name, address },
        },
      })
      setEditingProperty(null)
      setName('')
      setAddress('')
      toastManager.add({
        type: 'success',
        title: 'Property Updated',
        description: `Successfully updated ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to update property')
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (prop: (typeof properties)[0]) => {
    setEditingProperty(prop)
    setName(prop.name)
    setAddress(prop.address)
    setError(null)
  }

  const cancelForm = () => {
    setShowAddModal(false)
    setEditingProperty(null)
    setName('')
    setAddress('')
    setError(null)
  }

  const isModalOpen = showAddModal || editingProperty !== null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Properties"
        description="Buildings and compounds in your rental portfolio."
        action={
          <Button
            onClick={() => {
              setName('')
              setAddress('')
              setError(null)
              setShowAddModal(true)
            }}
          >
            <Plus aria-hidden="true" />
            Add Property
          </Button>
        }
      />

      <RegistryFrame
        title="All properties"
        description="Each property groups the rooms you rent out."
        searchPlaceholder="Search by name or address"
        registry={registry}
        empty={
          <Empty>
            <EmptyMedia variant="icon">
              <Building2 aria-hidden="true" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No Properties Registered</EmptyTitle>
              <EmptyDescription>
                You haven't added any buildings or property assets yet. Click
                "Add Property" to create one.
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button
                onClick={() => {
                  setName('')
                  setAddress('')
                  setError(null)
                  setShowAddModal(true)
                }}
                size="sm"
              >
                <Plus className="size-4" aria-hidden="true" />
                Add First Property
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>Property</TableHead>
              <TableHead className="max-sm:hidden">Address</TableHead>
              <TableHead className="max-md:hidden">Added</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {registry.rows.map((property) => (
              <TableRow key={property.id}>
                <TableCell>
                  <div className="font-medium">{property.name}</div>
                  <div className="mt-1.5 text-xs text-muted-foreground sm:hidden">
                    {property.address}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground max-sm:hidden">
                  {property.address}
                </TableCell>
                <TableCell className="text-muted-foreground max-md:hidden">
                  {formatDateInKathmandu(property.createdAt)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Edit ${property.name}`}
                    onClick={() => startEdit(property)}
                  >
                    <Pencil aria-hidden="true" />
                    Edit
                  </Button>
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
              {editingProperty ? 'Edit Property' : 'Add Property'}
            </DialogTitle>
            <DialogDescription>
              {editingProperty
                ? 'Update property details and address.'
                : 'Register a new building or property asset for room allocation.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={editingProperty ? handleEditSubmit : handleAddSubmit}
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
                <FieldLabel>Property Name</FieldLabel>
                <Input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Baneshwor House, Lakeside Villa"
                />
              </Field>

              <Field>
                <FieldLabel>Address / Location</FieldLabel>
                <Input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. New Baneshwor, Kathmandu"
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
                {editingProperty ? 'Save Changes' : 'Create Property'}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
