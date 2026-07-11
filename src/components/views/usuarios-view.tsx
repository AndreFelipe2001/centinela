"use client"

import { useCallback, useState } from "react"
import { X } from "lucide-react"
import { toast } from "sonner"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  useAsignaciones,
  useCreateUsuario,
  useDeleteUsuario,
  useGroups,
  usePerfiles,
  useUpdateUsuario,
  useUsuarios,
} from "@/hooks/queries"
import type { Usuario } from "@/lib/store"
import { useStore } from "@/lib/store"

function createTempAssignmentId() {
  return `temp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function UsuariosView() {
  const { currentUserIsAdmin } = useStore()
  const { data: usuarios = [] } = useUsuarios({ enabled: currentUserIsAdmin })
  const { data: groups = [] } = useGroups()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const createUsuario = useCreateUsuario()
  const updateUsuario = useUpdateUsuario()
  const deleteUsuario = useDeleteUsuario()
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [nombre, setNombre] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [isAdmin, setIsAdmin] = useState(false)
  const [userToDelete, setUserToDelete] = useState<Usuario | null>(null)
  const [asigState, setAsigState] = useState<{ tempId: string; grupoId: string; perfilId: string }[]>([])

  const canManage = currentUserIsAdmin

  const openCreate = useCallback(() => {
    setEditId(null)
    setNombre("")
    setEmail("")
    setPassword("")
    setIsAdmin(false)
    setAsigState([])
    setModalOpen(true)
  }, [])

  const openEdit = useCallback((user: Usuario) => {
    setEditId(user.id)
    setNombre(user.nombre)
    setEmail(user.email)
    setPassword("")
    setIsAdmin(user.isAdmin)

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

  const saveUsuario = useCallback(async () => {
    if (!nombre.trim() || !email.trim()) {
      toast.error("Completa la informacion del usuario", {
        description: "Nombre y correo son obligatorios.",
      })
      return
    }

    if (!editId && password.trim().length < 6) {
      toast.error("Contrasena invalida", {
        description: "La contrasena inicial debe tener al menos 6 caracteres.",
      })
      return
    }

    if (!canManage) {
      toast.error("No tienes permisos para administrar usuarios.")
      return
    }

    const payload = {
      nombre: nombre.trim(),
      email: email.trim(),
      isAdmin,
      ...(password.trim() ? { password: password.trim() } : {}),
      asignaciones: asigState.map((assignment) => ({
        grupoId: assignment.grupoId,
        perfilId: assignment.perfilId,
      })),
    }

    try {
      if (editId) {
        await updateUsuario.mutateAsync({
          id: editId,
          ...payload,
        })
        toast.success("Usuario actualizado", {
          description: `Los cambios de "${nombre.trim()}" fueron guardados.`,
        })
      } else {
        await createUsuario.mutateAsync({
          ...payload,
          password: password.trim(),
        })
        toast.success("Usuario creado", {
          description: `El usuario "${nombre.trim()}" quedo registrado.`,
        })
      }

      setModalOpen(false)
    } catch (error) {
      toast.error(editId ? "No fue posible actualizar el usuario" : "No fue posible crear el usuario", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [nombre, email, password, editId, asigState, canManage, isAdmin, updateUsuario, createUsuario])

  const deleteUsuarioAction = useCallback(() => {
    if (!canManage || !userToDelete) return
    deleteUsuario.mutate(userToDelete.id, {
      onSuccess: () => {
        toast.success("Usuario eliminado", {
          description: `El usuario "${userToDelete.nombre}" fue eliminado.`,
        })
      },
      onError: (error) => {
        toast.error("No fue posible eliminar el usuario", {
          description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
        })
      },
    })
    setUserToDelete(null)
  }, [canManage, deleteUsuario, userToDelete])

  const addAsignacion = useCallback(() => {
    if (perfiles.length === 0) {
      toast.error("No hay perfiles disponibles", {
        description: "Crea al menos un perfil antes de agregar asignaciones.",
      })
      return
    }

    const availableGroups = groups.filter((group) => !asigState.some((assignment) => assignment.grupoId === group.id))
    if (availableGroups.length === 0) return

    setAsigState((previous) => [
      ...previous,
      {
        tempId: createTempAssignmentId(),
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
                {user.isAdmin ? <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">Admin global</span> : null}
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
            <label className="col-span-2 flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-3 py-3 max-sm:col-span-1">
              <input
                type="checkbox"
                checked={isAdmin}
                onChange={(event) => setIsAdmin(event.target.checked)}
                className="mt-1 size-4 accent-primary"
              />
              <div className="grid gap-1">
                <span className="font-bold text-foreground">Administrador global</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Tendrá acceso total al sistema sin depender de perfiles ni asignaciones por grupo.
                </span>
              </div>
            </label>
          </div>

          <hr className="border-border" />

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Asignaciones a grupos</h4>
            {isAdmin ? (
              <div className="mb-3 rounded-xl border border-dashed border-border bg-muted px-4 py-3 text-sm text-muted-foreground">
                Este usuario es administrador global. Las asignaciones siguen siendo opcionales y no controlan su acceso.
              </div>
            ) : null}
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
