import type { Grupo, Asignacion, Perfil, Usuario } from "@/lib/store"
import { getCompatiblePermissionIds } from "@/lib/system-defaults"

export function groupName(groups: Grupo[], id: string): string {
  return groups.find((g) => g.id === id)?.name ?? "Sin grupo"
}

export function userName(usuarios: Usuario[], id: string): string {
  return usuarios.find((u) => u.id === id)?.nombre ?? "Usuario"
}

export function perfilName(perfiles: Perfil[], id: string): string {
  return perfiles.find((p) => p.id === id)?.nombre ?? "Sin perfil"
}

export function asignacionesUsuario(asignaciones: Asignacion[], usuarioId: string): Asignacion[] {
  return asignaciones.filter((a) => a.usuarioId === usuarioId)
}

export function gruposDeUsuario(groups: Grupo[], asignaciones: Asignacion[], usuarioId: string): Grupo[] {
  const asig = asignaciones.filter((a) => a.usuarioId === usuarioId)
  return groups.filter((g) => asig.some((a) => a.grupoId === g.id))
}

export function perfilEnGrupo(asignaciones: Asignacion[], perfiles: Perfil[], usuarioId: string, grupoId: string): Perfil | null {
  const asig = asignaciones.find((a) => a.usuarioId === usuarioId && a.grupoId === grupoId)
  if (!asig) return null
  return perfiles.find((p) => p.id === asig.perfilId) ?? null
}

function perfilTienePermiso(perfil: Perfil | null, permisoId: string): boolean {
  if (!perfil) return false
  return getCompatiblePermissionIds(permisoId).some((permiso) => perfil.permisos.includes(permiso))
}

export function tienePermisoEnGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, grupoId: string, permisoId: string, isAdmin = false
): boolean {
  if (!usuarioId) return false
  if (isAdmin) return true
  const perfil = perfilEnGrupo(asignaciones, perfiles, usuarioId, grupoId)
  return perfilTienePermiso(perfil, permisoId)
}

export function tienePermisoGlobal(
  asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, permisoId: string, isAdmin = false
): boolean {
  if (!usuarioId) return false
  if (isAdmin) return true
  return asignaciones.some((a) => {
    if (a.usuarioId !== usuarioId) return false
    const perfil = perfiles.find((p) => p.id === a.perfilId) ?? null
    return perfilTienePermiso(perfil, permisoId)
  })
}

export function gruposConPermiso(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, permisoId: string, isAdmin = false
): Grupo[] {
  if (!usuarioId) return []
  if (isAdmin) return groups
  return groups.filter((g) => tienePermisoEnGrupo(asignaciones, perfiles, usuarioId, g.id, permisoId, isAdmin))
}

export function puedeCrearFlujo(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[], currentUserId: string | null, currentUserIsAdmin = false
): boolean {
  if (!currentUserId) return false
  return gruposConPermiso(groups, asignaciones, perfiles, currentUserId, "flujos.crear", currentUserIsAdmin).length > 0
}

export function puedeCrearTarea(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[], currentUserId: string | null, currentUserIsAdmin = false
): boolean {
  if (!currentUserId) return false
  return gruposConPermiso(groups, asignaciones, perfiles, currentUserId, "tareas.crear", currentUserIsAdmin).length > 0
}

export function puedeCrearGrupo(
  _asignaciones: Asignacion[], _perfiles: Perfil[], currentUserId: string | null, currentUserIsAdmin = false
): boolean {
  return Boolean(currentUserId) && currentUserIsAdmin
}

export function puedeEditarGrupo(
  _asignaciones: Asignacion[], _perfiles: Perfil[],
  currentUserId: string | null, _grupoId: string, currentUserIsAdmin = false
): boolean {
  return Boolean(currentUserId) && currentUserIsAdmin
}

export function puedeEjecutarEnGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[],
  currentUserId: string | null, grupoId: string, currentUserIsAdmin = false
): boolean {
  return tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", grupoId, "flujos.ejecutar", currentUserIsAdmin)
}
