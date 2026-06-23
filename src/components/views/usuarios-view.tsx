"use client"

import { useCallback, useState } from "react"
import { X } from "lucide-react"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  useAsignaciones,
  useCreateAsignacion,
  useCreateUsuario,
  useDeleteAsignacion,
  useDeleteUsuario,
  useGroups,
  usePerfiles,
  useUpdateUsuario,
  useUsuarios,
} from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import type { Usuario } from "@/lib/store"
import { useStore } from "@/lib/store"

export function UsuariosView() {
  const { currentUserId } = useStore()
  const { data: usuarios = [] } = useUsuarios()
  const { data: groups = [] } = useGroups()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const createUsuario = useCreateUsuario()
  const updateUsuario = useUpdateUsuario()
  const deleteUsuario = useDeleteUsuario()
  const createAsignacion = useCreateAsignacion()
  const deleteAsignacion = useDeleteAsignacion()
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [nombre, setNombre] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [userToDelete, setUserToDelete] = useState<Usuario | null>(null)
  const [asigState, setAsigState] = useState<{ tempId: string; grupoId: string; perfilId: string }[]>([])

  const canManage = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "sistema.usuarios")

  const openCreate = useCallback(() => {
    setEditId(null)
    setNombre("")
    setEmail("")
    setPassword("")
    setAsigState([])
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((user: Usuario) => {
    setEditId(user.id)
    setNombre(user.nombre)
    setEmail(user.email)
    setPassword("")

    const userAssignments = asignaciones
      .filter((assignment) => assignment.usuarioId === user.id)
      .map((assignment) => ({
        tempId: assignment.id,
        grupoId: assignment.grupoId,
        perfilId: assignment.perfilId,
      }))

    setAsigState(userAssignments)
    setModalOpen(true)
  }, [asignaciones])

  const saveUsuario = useCallback(() => {
    if (!nombre.trim() || !email.trim()) return
    if (!editId && password.trim().length < 6) return
    if (!canManage) return

    if (editId) {
      updateUsuario.mutate({
        id: editId,
        nombre: nombre.trim(),
        email: email.trim(),
        ...(password.trim() ? { password: password.trim() } : {}),
      })
    } else {
      createUsuario.mutate(
        { nombre: nombre.trim(), email: email.trim(), password: password.trim() },
        {
          onSuccess: (data) => {
            const userId = (data as { id: string }).id

            asigState.forEach((assignment) => {
              if (assignment.tempId.startsWith("temp_")) {
                createAsignacion.mutate({
                  usuarioId: userId,
                  grupoId: assignment.grupoId,
                  perfilId: assignment.perfilId,
                })
              }
            })
          },
        }
      )
    }

    if (editId) {
      const keptIds: string[] = []

      asigState.forEach((assignment) => {
        if (assignment.tempId.startsWith("temp_")) {
          createAsignacion.mutate({
            usuarioId: editId,
            grupoId: assignment.grupoId,
            perfilId: assignment.perfilId,
          })
        } else {
          const existing = asignaciones.find((item) => item.id === assignment.tempId)

          if (existing && existing.perfilId !== assignment.perfilId) {
            deleteAsignacion.mutate(assignment.tempId)
            createAsignacion.mutate({
              usuarioId: editId,
              grupoId: assignment.grupoId,
              perfilId: assignment.perfilId,
            })
          }

          keptIds.push(assignment.tempId)
        }
      })

      const toRemove = asignaciones.filter((assignment) => assignment.usuarioId === editId && !keptIds.includes(assignment.id))
      toRemove.forEach((assignment) => deleteAsignacion.mutate(assignment.id))
    }

    setModalOpen(false)
  }, [nombre, email, password, editId, asigState, canManage, createUsuario, updateUsuario, createAsignacion, deleteAsignacion, asignaciones])

  const deleteUsuarioAction = useCallback(() => {
    if (!canManage || !userToDelete) return
    deleteUsuario.mutate(userToDelete.id)
    setUserToDelete(null)
  }, [canManage, deleteUsuario, userToDelete])

  const addAsignacion = useCallback(() => {
    const availableGroups = groups.filter((group) => !asigState.some((assignment) => assignment.grupoId === group.id))
    if (availableGroups.length === 0) return

    setAsigState((previous) => [
      ...previous,
      {
        tempId: `temp_${crypto.randomUUID()}`,
        grupoId: availableGroups[0].id,
        perfilId: perfiles[0]?.id ?? "",
      },
    ])
  }, [asigState, groups, perfiles])

  const removeAsignacionRow = useCallback((tempId: string) => {
    setAsigState((previous) => previous.filter((assignment) => assignment.tempId !== tempId))
  }, [])

  const updateAsignacionRow = useCallback((tempId: string, field: "grupoId" | "perfilId", value: string) => {
    setAsigState((previous) =>
      previous.map((assignment) => (
        assignment.tempId === tempId
          ? { ...assignment, [field]: value }
          : assignment
      ))
    )
  }, [])

  const availableGroups = groups.filter((group) => !asigState.some((assignment) => assignment.grupoId === group.id))

  return (<>

      <SectionHeader
        title="Usuarios"
        description="Usuarios del sistema con asignacion a grupos."
        action={canManage && <Button size="sm" onClick={openCreate}>Nuevo usuario</Button>}
      />

      <DataTable
        columns={[
          {
            key: "name",
            header: "Usuario",
            cell: (user: Usuario) => (
              <div>
                <span className="block font-extrabold text-foreground">{user.nombre}</span>
                <span className="block text-xs text-muted-foreground">{user.email}</span>
              </div>
            ),
          },
          {
            key: "asignaciones",
            header: "Asignaciones",
            cell: (user: Usuario) => `${asignaciones.filter((assignment) => assignment.usuarioId === user.id).length} grupo(s)`,
          },
          {
            key: "actions",
            header: "Acciones",
            className: "w-1",
            cell: (user: Usuario) => (
              canManage ? (
                <div className="flex gap-2">
                  <Button variant="outline" size="xs" onClick={() => openEdit(user)}>Editar</Button>
                  <Button
                    variant="outline"
                    size="xs"
                    className="border-destructive/30 text-destructive hover:bg-destructive/10"
                    onClick={() => setUserToDelete(user)}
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
        data={usuarios}
        emptyMessage="No hay usuarios registrados."
        minWidth="620px"
      />

      <ModalWrapper
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? "Editar usuario" : "Crear usuario"}
        size="default"
      >
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <label className="grid gap-1.5 font-bold text-foreground">
              Nombre
              <Input value={nombre} onChange={(event) => setNombre(event.target.value)} placeholder="Nombre completo" />
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Email
              <Input type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@ejemplo.com" />
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              {editId ? "Nueva contrasena" : "Contrasena"}
              <Input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={editId ? "Dejar en blanco para conservarla" : "Minimo 6 caracteres"}
              />
            </label>
          </div>

          <hr className="border-border" />

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Asignaciones a grupos</h4>
            {asigState.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-muted px-4 py-3 text-center text-sm text-muted-foreground">
                Sin asignaciones
              </div>
            ) : (
              <div className="grid gap-1.5">
                {asigState.map((assignment) => (
                  <div key={assignment.tempId} className="flex items-center gap-2 rounded-xl border border-border bg-muted p-2">
                    <NativeSelect
                      value={assignment.grupoId}
                      onChange={(event) => updateAsignacionRow(assignment.tempId, "grupoId", event.target.value)}
                      className="min-w-[140px]"
                    >
                      {groups.filter((group) => group.id === assignment.grupoId || !asigState.some((a) => a.grupoId === group.id))
                        .map((group) => (
                          <option key={group.id} value={group.id}>{group.name}</option>
                      ))}
                    </NativeSelect>
                    <NativeSelect
                      value={assignment.perfilId}
                      onChange={(event) => updateAsignacionRow(assignment.tempId, "perfilId", event.target.value)}
                      className="flex-1"
                    >
                      {perfiles.map((perfil) => (
                        <option key={perfil.id} value={perfil.id}>{perfil.nombre}</option>
                      ))}
                    </NativeSelect>
                    <Button variant="ghost" size="icon-xs" onClick={() => removeAsignacionRow(assignment.tempId)}>
                      <X className="size-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {availableGroups.length > 0 && (
              <Button variant="outline" size="sm" className="mt-2" onClick={addAsignacion}>
                Agregar asignacion
              </Button>
            )}
          </div>

          <Button className="w-full" onClick={saveUsuario}>
            {editId ? "Guardar cambios" : "Guardar usuario"}
          </Button>
        </div>
      </ModalWrapper>

      <ConfirmActionDialog
        open={userToDelete !== null}
        title="Eliminar usuario"
        description={
          userToDelete
            ? `Se eliminara el usuario "${userToDelete.nombre}" y todas sus asignaciones. Esta accion no se puede deshacer.`
            : "Esta accion no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onOpenChange={(open) => {
          if (!open) {
            setUserToDelete(null)
          }
        }}
        onConfirm={deleteUsuarioAction}
      />
    
  </>)
}
