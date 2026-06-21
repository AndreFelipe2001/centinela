import "server-only"
import { prisma } from "@/lib/prisma"

async function getPermisosUsuario(userId: string) {
  const asignaciones = await prisma.asignacion.findMany({
    where: { usuarioId: userId },
    include: { perfil: true },
  })

  return new Set(
    asignaciones.flatMap((asignacion) => asignacion.perfil?.permisos ?? [])
  )
}

export async function assertGlobalPermission(userId: string, permiso: string) {
  const permisos = await getPermisosUsuario(userId)

  if (!permisos.has(permiso)) {
    throw new Error("Forbidden")
  }
}

export async function assertGroupPermission(userId: string, grupoId: string, permiso: string) {
  const asignacion = await prisma.asignacion.findFirst({
    where: { usuarioId: userId, grupoId },
    include: { perfil: true },
  })

  if (!asignacion?.perfil?.permisos.includes(permiso)) {
    throw new Error("Forbidden")
  }
}
