import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { getRooms, createRoom, updateRoom } from '#/server/rooms.functions'
import { getProperties } from '#/server/properties.functions'
import {
  PageHeader,
  RegistryFrame,
  StatusBadge,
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
import {
  Select,
  SelectPopup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '#/components/ui/select'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { Switch } from '#/components/ui/switch'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '#/components/ui/empty'
import { toastManager } from '#/components/ui/toast'
import { AlertCircle, DoorOpen, Pencil, Plus } from 'lucide-react'

export const Route = createFileRoute('/_authed/rooms')({
  loader: async () => {
    const roomsList = await getRooms()
    const propertiesList = await getProperties()
    return { rooms: roomsList, properties: propertiesList }
  },
  component: RoomsPage,
})

function RoomsPage() {
  const { rooms, properties } = Route.useLoaderData()
  const router = useRouter()
  const registry = useRegistry(
    rooms,
    (r) =>
      `${r.name} ${r.propertyName} ${r.floor ?? ''} ${r.description ?? ''}`,
  )

  // Modal / Form States
  const [showAddModal, setShowAddModal] = useState(false)
  const [editingRoom, setEditingRoom] = useState<(typeof rooms)[0] | null>(null)

  const [propertyId, setPropertyId] = useState('')
  const [name, setName] = useState('')
  const [floor, setFloor] = useState('')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Submit Handler for Add
  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!propertyId) {
      setError('Please select a property')
      return
    }

    setSubmitting(true)

    try {
      await createRoom({
        data: {
          propertyId,
          name,
          floor: floor || null,
          description: description || null,
          isActive,
        },
      })
      resetForm()
      setShowAddModal(false)
      toastManager.add({
        type: 'success',
        title: 'Room Added',
        description: `Successfully added room ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to add room')
    } finally {
      setSubmitting(false)
    }
  }

  // Submit Handler for Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRoom) return
    setError(null)
    setSubmitting(true)

    try {
      await updateRoom({
        data: {
          id: editingRoom.id,
          data: {
            name,
            floor: floor || null,
            description: description || null,
            isActive,
          },
        },
      })
      resetForm()
      setEditingRoom(null)
      toastManager.add({
        type: 'success',
        title: 'Room Updated',
        description: `Successfully updated room ${name}.`,
      })
      router.invalidate()
    } catch (err: any) {
      setError(err?.message || 'Failed to update room')
    } finally {
      setSubmitting(false)
    }
  }

  const startEdit = (room: (typeof rooms)[0]) => {
    setEditingRoom(room)
    setName(room.name)
    setFloor(room.floor || '')
    setDescription(room.description || '')
    setIsActive(room.isActive)
    setError(null)
  }

  const resetForm = () => {
    setPropertyId('')
    setName('')
    setFloor('')
    setDescription('')
    setIsActive(true)
    setError(null)
  }

  const cancelForm = () => {
    resetForm()
    setShowAddModal(false)
    setEditingRoom(null)
  }

  const isModalOpen = showAddModal || editingRoom !== null

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rooms"
        description="Rentable units across all of your properties."
        action={
          <Button
            onClick={() => {
              resetForm()
              setShowAddModal(true)
            }}
          >
            <Plus aria-hidden="true" />
            Add Room
          </Button>
        }
      />

      <RegistryFrame
        title="All rooms"
        description="Only active rooms can be assigned to a new lease."
        searchPlaceholder="Search by room or property"
        registry={registry}
        empty={
          <Empty>
            <EmptyMedia variant="icon">
              <DoorOpen aria-hidden="true" />
            </EmptyMedia>
            <EmptyHeader>
              <EmptyTitle>No Rooms Registered</EmptyTitle>
              <EmptyDescription>
                No rental rooms or flats found. Click "Add Room" to configure
                your first unit.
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
                Add First Room
              </Button>
            </EmptyContent>
          </Empty>
        }
      >
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>Room</TableHead>
              <TableHead className="max-sm:hidden">Property</TableHead>
              <TableHead className="max-md:hidden">Floor</TableHead>
              <TableHead className="max-lg:hidden">Description</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {registry.rows.map((room) => (
              <TableRow key={room.id}>
                <TableCell>
                  <div className="font-medium">{room.name}</div>
                  <div className="mt-1.5 text-xs text-muted-foreground sm:hidden">
                    {room.propertyName}
                  </div>
                </TableCell>
                <TableCell className="max-sm:hidden">
                  {room.propertyName}
                </TableCell>
                <TableCell className="text-muted-foreground max-md:hidden">
                  {room.floor || '—'}
                </TableCell>
                <TableCell className="max-w-64 truncate text-muted-foreground max-lg:hidden">
                  {room.description || '—'}
                </TableCell>
                <TableCell>
                  <StatusBadge status={room.isActive ? 'active' : 'inactive'} />
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Edit ${room.name}`}
                    onClick={() => startEdit(room)}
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
            <DialogTitle>{editingRoom ? 'Edit Room' : 'Add Room'}</DialogTitle>
            <DialogDescription>
              {editingRoom
                ? 'Update unit naming, floor, and availability status.'
                : 'Configure a room or unit for tenancy.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={editingRoom ? handleEditSubmit : handleAddSubmit}
            className="contents"
          >
            <DialogPanel className="flex flex-col gap-4">
              {error && (
                <Alert variant="error">
                  <AlertCircle />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}

              {/* Property selection (only on creation) */}
              {!editingRoom && (
                <Field>
                  <FieldLabel>Property Selection</FieldLabel>
                  <Select
                    items={properties.map((p) => ({
                      label: `${p.name} (${p.address})`,
                      value: p.id,
                    }))}
                    value={propertyId}
                    onValueChange={(val) =>
                      setPropertyId(val ? String(val) : '')
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="-- Choose Property --" />
                    </SelectTrigger>
                    <SelectPopup>
                      {properties.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name} ({p.address})
                        </SelectItem>
                      ))}
                    </SelectPopup>
                  </Select>
                </Field>
              )}

              <Field>
                <FieldLabel>Room Name / Number</FieldLabel>
                <Input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Room 101, Flat 2B"
                />
              </Field>

              <Field>
                <FieldLabel>Floor</FieldLabel>
                <Input
                  type="text"
                  value={floor}
                  onChange={(e) => setFloor(e.target.value)}
                  placeholder="e.g. Ground Floor, 2nd Floor"
                />
              </Field>

              <Field>
                <FieldLabel>Description (Optional)</FieldLabel>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Attached balcony, North-facing, sunny"
                  rows={3}
                />
              </Field>

              <div className="flex items-center gap-3 pt-1">
                <Switch
                  id="isActive"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
                <label
                  htmlFor="isActive"
                  className="text-sm font-medium cursor-pointer select-none"
                >
                  Active (Available for leasing)
                </label>
              </div>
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
                {editingRoom ? 'Save Changes' : 'Create Room'}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </div>
  )
}
