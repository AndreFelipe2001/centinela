"use client"

import { useCallback, useState } from "react"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useAsignaciones, useCreatePerfil, useDeletePerfil, usePerfiles, useUpdatePerfil } from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import { ALL_PERMISOS, useStore } from "@/lib/store"
import type { Perfil } from "@/lib/store"

export function PerfilesView() {
  const { currentUserId, currentUserIsAdmin } = useStore()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const createPerfil = useCreatePerfil()
  const updatePerfil = useUpdatePerfil()
  const deletePerfil = useDeletePerfil()
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [profileToDelete, setProfileToDelete] = useState<Perfil | null>(null)
  const [nombre, setNombre] = useState("")
  const [selectedPermisos, setSelectedPermisos] = useState<string[]>([])

  const canManage = currentUserIsAdmin

  const openCreate = useCallback(() => {
    setEditId(null)
    setNombre("")
    setSelectedPermisos(["grupos.ver_detalle", "flujos.ver", "ejecuciones.ver"])
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((perfil: Perfil) => {
    setEditId(perfil.id)
    setNombre(perfil.nombre)
    setSelectedPermisos(perfil.permisos)
    setModalOpen(true)
  }, [])

  const togglePermiso = useCallback((permisoId: string) => {
    setSelectedPermisos((previous) => (
      previous.includes(permisoId)
        ? previous.filter((id) => id !== permisoId)
        : [...previous, permisoId]
    ))
  }, [])

  const savePerfil = useCallback(() => {
    if (!nombre.trim() || selectedPermisos.length === 0) return
    if (!canManage) return

    if (editId) {
      updatePerfil.mutate({ id: editId, nombre: nombre.trim(), permisos: selectedPermisos })
    } else {
      createPerfil.mutate({ nombre: nombre.trim(), permisos: selectedPermisos })
    }

    setModalOpen(false)
  }, [nombre, selectedPermisos, editId, canManage, createPerfil, updatePerfil])

  const deletePerfilAction = useCallback(() => {
    if (!canManage || !profileToDelete) return
    deletePerfil.mutate(profileToDelete.id)
    setProfileToDelete(null)
  }, [canManage, deletePerfil, profileToDelete])

  const groups: Record<string, { id: string; label: string; desc: string }[]> = {}

  ALL_PERMISOS.forEach((permiso) => {
    const category = permiso.id.split(".")[0]
    if (!groups[category]) groups[category] = []
    groups[category].push(permiso)
  })

  const catLabels: Record<string, string> = {
    grupos: "Grupos",
    flujos: "Flujos",
    tareas: "Tareas",
    ejecuciones: "Ejecuciones",
    logs: "Logs",
    recursos: "Recursos",
    artifacts: "Artifacts",
    usuarios: "Usuarios",
    perfiles: "Perfiles",
    asignaciones: "Asignaciones",
    configuracion: "Configuracion",
  }

  return (<>

      <SectionHeader
        title="Perfiles"
        description="Listas de permisos que definen acciones sobre los grupos."
        action={canManage && <Button size="sm" onClick={openCreate}>Nuevo perfil</Button>}
      />

      <DataTable
        columns={[
          {
            key: "name",
            header: "Perfil",
            cell: (perfil: Perfil) => <span className="font-extrabold text-foreground">{perfil.nombre}</span>,
          },
          {
            key: "permisos",
            header: "Permisos",
            cell: (perfil: Perfil) => `${perfil.permisos.length} permiso(s)`,
          },
          {
            key: "asignaciones",
            header: "Asignaciones",
            cell: (perfil: Perfil) => `${asignaciones.filter((assignment) => assignment.perfilId === perfil.id).length} asignacion(es)`,
          },
          {
            key: "actions",
            header: "Acciones",
            className: "w-1",
            cell: (perfil: Perfil) => (
              canManage ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="xs" onClick={() => openEdit(perfil)}>Editar</Button>
                  <Button
                    variant="outline"
                    size="xs"
                    className="border-destructive/30 text-destructive hover:bg-destructive/10"
                    onClick={() => setProfileToDelete(perfil)}
                  >
                    Eliminar
                  </Button>
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Sin acceso</span>
              )
            ),
          },
        ]}
        data={perfiles}
        emptyMessage="No hay perfiles registrados."
        minWidth="620px"
      />

      <ModalWrapper
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? "Editar perfil" : "Crear perfil"}
        size="default"
      >
        <div className="grid gap-4">
          <label className="grid gap-1.5 font-bold text-foreground">
            Nombre del perfil
            <Input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Ej: Operador" />
          </label>

          <div className="grid gap-3">
            {Object.entries(groups).map(([category, permisos]) => (
              <div key={category} className="rounded-xl border border-border bg-muted p-3">
                <strong className="mb-1 block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {catLabels[category] ?? category}
                </strong>
                {permisos.map((permiso) => (
                  <label
                    key={permiso.id}
                    className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-foreground transition-colors hover:bg-primary/5"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPermisos.includes(permiso.id)}
                      onChange={() => togglePermiso(permiso.id)}
                      className="size-[18px] accent-primary"
                    />
                    <span className="shrink-0">{permiso.label}</span>
                    <small className="font-normal text-muted-foreground">{permiso.desc}</small>
                  </label>
                ))}
              </div>
            ))}
          </div>

          <Button className="w-full" onClick={savePerfil}>
            {editId ? "Guardar cambios" : "Guardar perfil"}
          </Button>
        </div>
      </ModalWrapper>

      <ConfirmActionDialog
        open={profileToDelete !== null}
        title="Eliminar perfil"
        description={
          profileToDelete
            ? `Se eliminara el perfil "${profileToDelete.nombre}" y las asignaciones relacionadas. Esta accion no se puede deshacer.`
            : "Esta accion no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onOpenChange={(open) => {
          if (!open) {
            setProfileToDelete(null)
          }
        }}
        onConfirm={deletePerfilAction}
      />
    
  </>)
}
