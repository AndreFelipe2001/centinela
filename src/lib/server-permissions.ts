import "server-only"
import { prisma } from "@/lib/prisma"
import { getCompatiblePermissionIds } from "@/lib/system-defaults"

function hasPermission(permisos: string[], permiso: string) {
  const compatibles = getCompatiblePermissionIds(permiso)
  return compatibles.some((candidate) => permisos.includes(candidate))
}

async function getUserAccessSnapshot(userId: string) {
  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      isAdmin: true,
      asignaciones: {
        include: {
          perfil: {
            select: {
              permisos: true,
            },
          },
        },
      },
    },
  })
}

export async function isAdminUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  })

  return Boolean(user?.isAdmin)
}

export async function assertAdminUser(userId: string) {
  if (!(await isAdminUser(userId))) {
    throw new Error("Forbidden")
  }
}

export async function getAuthorizedGroupIdsForPermission(userId: string, permiso: string) {
  const user = await getUserAccessSnapshot(userId)

  if (!user) {
    throw new Error("Forbidden")
  }

  if (user.isAdmin) {
    const groups = await prisma.grupo.findMany({ select: { id: true } })
    return groups.map((group) => group.id)
  }

  return user.asignaciones
    .filter((asignacion) => hasPermission(asignacion.perfil?.permisos ?? [], permiso))
    .map((asignacion) => asignacion.grupoId)
    .filter((grupoId): grupoId is string => Boolean(grupoId))
}

export async function getAssignedGroupIds(userId: string) {
  const user = await getUserAccessSnapshot(userId)

  if (!user) {
    throw new Error("Forbidden")
  }

  if (user.isAdmin) {
    const groups = await prisma.grupo.findMany({ select: { id: true } })
    return groups.map((group) => group.id)
  }

  return user.asignaciones
    .map((asignacion) => asignacion.grupoId)
    .filter((grupoId): grupoId is string => Boolean(grupoId))
}

export async function assertGroupPermission(userId: string, grupoId: string, permiso: string) {
  const user = await getUserAccessSnapshot(userId)

  if (!user) {
    throw new Error("Forbidden")
  }

  if (user.isAdmin) {
    return
  }

  const asignacion = user.asignaciones.find((item) => item.grupoId === grupoId)
  if (!asignacion?.perfil || !hasPermission(asignacion.perfil.permisos, permiso)) {
    throw new Error("Forbidden")
  }
}

export async function assertGroupPermissions(
  userId: string,
  grupoIds: string[],
  permiso: string,
  options?: { requireAll?: boolean }
) {
  const uniqueGroupIds = [...new Set(grupoIds.filter(Boolean))]
  if (uniqueGroupIds.length === 0) {
    throw new Error("Forbidden")
  }

  if (await isAdminUser(userId)) {
    return
  }

  const results = await Promise.all(
    uniqueGroupIds.map(async (groupId) => {
      try {
        await assertGroupPermission(userId, groupId, permiso)
        return true
      } catch {
        return false
      }
    })
  )

  const requireAll = options?.requireAll ?? true
  const allowed = requireAll ? results.every(Boolean) : results.some(Boolean)
  if (!allowed) {
    throw new Error("Forbidden")
  }
}

export async function assertFlowPermission(userId: string, flowId: string, permiso: string) {
  const flow = await prisma.flow.findUnique({
    where: { id: flowId },
    select: { id: true, groupId: true },
  })

  if (!flow) {
    throw new Error("Not found")
  }

  if (!flow.groupId) {
    throw new Error("Forbidden")
  }

  await assertGroupPermission(userId, flow.groupId, permiso)
  return flow
}

export async function assertRunPermission(userId: string, runId: string, permiso: string) {
  const run = await prisma.scrapingRun.findUnique({
    where: { id: runId },
    select: {
      id: true,
      flow: {
        select: {
          id: true,
          groupId: true,
        },
      },
    },
  })

  if (!run) {
    throw new Error("Not found")
  }

  const grupoId = run.flow?.groupId
  if (!grupoId) {
    throw new Error("Forbidden")
  }

  await assertGroupPermission(userId, grupoId, permiso)
  return run
}

export async function assertResourcePermission(
  userId: string,
  resourceId: string,
  permiso: string,
  options?: {
    mode?: "any" | "all"
    nextGroupIds?: string[]
  }
) {
  const resource = await prisma.resource.findUnique({
    where: { id: resourceId },
    include: { groups: { select: { id: true } } },
  })

  if (!resource) {
    throw new Error("Not found")
  }

  if (await isAdminUser(userId)) {
    return resource
  }

  const existingGroupIds = resource.groups.map((group) => group.id)
  const nextGroupIds = options?.nextGroupIds ?? existingGroupIds
  const groupIdsToCheck = options?.mode === "all"
    ? [...new Set([...existingGroupIds, ...nextGroupIds])]
    : existingGroupIds

  await assertGroupPermissions(userId, groupIdsToCheck, permiso, {
    requireAll: options?.mode !== "any",
  })

  return resource
}

export async function assertGlobalPermission(userId: string, permiso: string) {
  const user = await getUserAccessSnapshot(userId)

  if (!user) {
    throw new Error("Forbidden")
  }

  if (user.isAdmin) {
    return
  }

  const permisos = user.asignaciones.flatMap((asignacion) => asignacion.perfil?.permisos ?? [])
  if (!hasPermission(permisos, permiso)) {
    throw new Error("Forbidden")
  }
}
