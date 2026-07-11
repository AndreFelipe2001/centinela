"use client"

import { useCallback, useState } from "react"
import { toast } from "sonner"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  useAsignaciones,
  useCreateGroup,
  useDeleteGroup,
  useFlows,
  useGroups,
  usePerfiles,
  useUpdateGroup,
} from "@/hooks/queries"
import { gruposConPermiso, perfilName, puedeCrearGrupo, puedeEditarGrupo } from "@/lib/permissions"
import type { Grupo } from "@/lib/store"
import { useStore } from "@/lib/store"

export function GroupsView() {
  const { currentUserId, currentUserIsAdmin } = useStore()
  const { data: groups = [] } = useGroups()
  const { data: flows = [] } = useFlows()
  const { data: asignaciones = [] } = useAsignaciones()
  const { data: perfiles = [] } = usePerfiles()
  const createGroup = useCreateGroup()
  const updateGroup = useUpdateGroup()
  const deleteGroup = useDeleteGroup()
  const [modalOpen, setModalOpen] = useState(false)
  const [editingGroup, setEditingGroup] = useState<Grupo | null>(null)
  const [groupToDelete, setGroupToDelete] = useState<Grupo | null>(null)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")

  const grupoIds = gruposConPermiso(groups, asignaciones, perfiles, currentUserId ?? "", "grupos.ver_detalle", currentUserIsAdmin).map((g) => g.id)

  const openCreate = useCallback(() => {
    setEditingGroup(null)
    setName("")
    setDescription("")
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((group: Grupo) => {
    setEditingGroup(group)
    setName(group.name)
    setDescription(group.description)
    setModalOpen(true)
  }, [])

  const save = useCallback(async () => {
    if (!name.trim()) return

    try {
      if (editingGroup) {
        await updateGroup.mutateAsync({
          id: editingGroup.id,
          name: name.trim(),
          description: description.trim(),
        })
        toast.success("Grupo actualizado", {
          description: "Los cambios se guardaron correctamente.",
        })
      } else {
        await createGroup.mutateAsync({
          name: name.trim(),
          description: description.trim(),
        })
        toast.success("Grupo creado", {
          description: "El grupo ya esta disponible en el listado.",
        })
      }

      setModalOpen(false)
    } catch (error) {
      toast.error("No fue posible guardar el grupo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [name, description, editingGroup, createGroup, updateGroup])

  const removeGroup = useCallback(async () => {
    if (!groupToDelete) return

    try {
      await deleteGroup.mutateAsync(groupToDelete.id)
      toast.success("Grupo eliminado", {
        description: "El grupo y sus relaciones asociadas fueron eliminados.",
      })
      setGroupToDelete(null)
    } catch (error) {
      toast.error("No fue posible eliminar el grupo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [deleteGroup, groupToDelete])

  const rows = currentUserIsAdmin ? groups : groups.filter((group) => grupoIds.includes(group.id))

  return (<>

      <SectionHeader
        title="Grupos"
        description="Compartimentos que agrupan flujos por area, sistema o proceso."
        action={puedeCrearGrupo(asignaciones, perfiles, currentUserId, currentUserIsAdmin) && <Button size="sm" onClick={openCreate}>Nuevo grupo</Button>}
      />

      <DataTable
        columns={[
          {
            key: "name",
            header: "Grupo",
            cell: (group: Grupo) => (
              <div>
                <span className="block font-extrabold text-foreground">{group.name}</span>
                <span className="block text-xs text-muted-foreground">{group.description || "Sin descripcion"}</span>
              </div>
            ),
          },
          {
            key: "flows",
            header: "Flujos",
            cell: (group: Grupo) => flows.filter((flow) => flow.groupId === group.id).length,
          },
          {
            key: "users",
            header: "Usuarios",
            cell: (group: Grupo) => asignaciones.filter((assignment) => assignment.grupoId === group.id).length,
          },
          {
            key: "perfiles",
            header: "Perfiles",
            cell: (group: Grupo) => {
              const perfilesEnGrupo = [
                ...new Set(
                  asignaciones
                    .filter((assignment) => assignment.grupoId === group.id)
                    .map((assignment) => perfilName(perfiles, assignment.perfilId))
                ),
              ]

              return (
                <span className="max-w-[200px] truncate text-xs text-muted-foreground">
                  {perfilesEnGrupo.join(", ") || "Sin perfiles"}
                </span>
              )
            },
          },
          {
            key: "actions",
            header: "Acciones",
            className: "w-1",
            cell: (group: Grupo) => (
              <div className="flex gap-2">
                {puedeEditarGrupo(asignaciones, perfiles, currentUserId, group.id, currentUserIsAdmin) && (
                  <>
                    <Button variant="outline" size="xs" onClick={() => openEdit(group)}>Editar</Button>
                    <Button
                      variant="outline"
                      size="xs"
                      className="border-destructive/30 text-destructive hover:bg-destructive/10"
                      onClick={() => setGroupToDelete(group)}
                    >
                      Eliminar
                    </Button>
                  </>
                )}
              </div>
            ),
          },
        ]}
        data={rows}
        emptyMessage="No hay grupos visibles."
        minWidth="620px"
      />

      <ModalWrapper
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingGroup ? "Editar grupo" : "Crear grupo"}
        size="small"
      >
        <div className="grid gap-4">
          <label className="grid gap-1.5 font-bold text-foreground">
            Nombre del grupo
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Ej: Sistemas de Informacion" />
          </label>
          <label className="grid gap-1.5 font-bold text-foreground">
            Descripcion
            <Textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe el proposito del grupo"
            />
          </label>
          <Button
            className="mt-2 w-full"
            onClick={save}
            disabled={createGroup.isPending || updateGroup.isPending}
          >
            {createGroup.isPending || updateGroup.isPending
              ? "Guardando..."
              : editingGroup
                ? "Guardar cambios"
                : "Guardar grupo"}
          </Button>
        </div>
      </ModalWrapper>

      <ConfirmActionDialog
        open={groupToDelete !== null}
        title="Eliminar grupo"
        description={
          groupToDelete
            ? `Se eliminara el grupo "${groupToDelete.name}" y sus relaciones asociadas. Esta accion no se puede deshacer.`
            : "Esta accion no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onOpenChange={(open) => {
          if (!open) {
            setGroupToDelete(null)
          }
        }}
        onConfirm={removeGroup}
      />
    
  </>)
}
