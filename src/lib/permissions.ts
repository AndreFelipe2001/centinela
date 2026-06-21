import type { Grupo, Asignacion, Perfil, Usuario } from "@/lib/store"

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

export function tienePermisoEnGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, grupoId: string, permisoId: string
): boolean {
  if (!usuarioId) return false
  const perfil = perfilEnGrupo(asignaciones, perfiles, usuarioId, grupoId)
  return perfil !== null && perfil.permisos.includes(permisoId)
}

export function tienePermisoGlobal(
  asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, permisoId: string
): boolean {
  if (!usuarioId) return false
  return asignaciones.some((a) => {
    if (a.usuarioId !== usuarioId) return false
    const perfil = perfiles.find((p) => p.id === a.perfilId)
    return perfil?.permisos.includes(permisoId) ?? false
  })
}

export function gruposConPermiso(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[],
  usuarioId: string, permisoId: string
): Grupo[] {
  if (!usuarioId) return []
  return groups.filter((g) => tienePermisoEnGrupo(asignaciones, perfiles, usuarioId, g.id, permisoId))
}

export function puedeCrearFlujo(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[], currentUserId: string | null
): boolean {
  if (!currentUserId) return false
  return gruposConPermiso(groups, asignaciones, perfiles, currentUserId, "flujos.crear").length > 0
}

export function puedeCrearTarea(
  groups: Grupo[], asignaciones: Asignacion[], perfiles: Perfil[], currentUserId: string | null
): boolean {
  if (!currentUserId) return false
  return gruposConPermiso(groups, asignaciones, perfiles, currentUserId, "tareas.crear").length > 0
}

export function puedeCrearGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[], currentUserId: string | null
): boolean {
  return tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "sistema.asignaciones")
}

export function puedeEditarGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[],
  currentUserId: string | null, grupoId: string
): boolean {
  return tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", grupoId, "grupos.editar")
}

export function puedeEjecutarEnGrupo(
  asignaciones: Asignacion[], perfiles: Perfil[],
  currentUserId: string | null, grupoId: string
): boolean {
  return tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", grupoId, "flujos.ejecutar")
}
