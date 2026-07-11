import "server-only"
import { prisma } from "@/lib/prisma"
import { DEFAULT_IDS } from "@/lib/system-defaults"

export type GroupPayload = {
  name: string
  description?: string
}

export async function listGroupsService(params?: { page?: number; pageSize?: number; search?: string; groupIds?: string[] }) {
  const groupIds = params?.groupIds?.filter(Boolean)

  if (!params) {
    return prisma.grupo.findMany({ orderBy: { name: "asc" } })
  }

  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20))
  const search = params.search || ""

  const where: Record<string, unknown> = {}
  if (groupIds && groupIds.length > 0) {
    where.id = { in: groupIds }
  } else if (params.groupIds) {
    return { data: [], total: 0, page, pageSize, totalPages: 0 }
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
    ]
  }

  const [data, total] = await Promise.all([
    prisma.grupo.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { name: "asc" },
    }),
    prisma.grupo.count({ where }),
  ])

  return { data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
}

export async function createGroupService(data: GroupPayload) {
  return prisma.grupo.create({
    data: {
      name: data.name.trim(),
      description: data.description?.trim() ?? "",
    },
  })
}

export async function createGroupForUserService(userId: string, data: GroupPayload) {
  return prisma.$transaction(async (tx) => {
    const group = await tx.grupo.create({
      data: {
        name: data.name.trim(),
        description: data.description?.trim() ?? "",
      },
    })

    await tx.asignacion.upsert({
      where: {
        usuarioId_grupoId: {
          usuarioId: userId,
          grupoId: group.id,
        },
      },
      update: {
        perfilId: DEFAULT_IDS.adminPerfil,
      },
      create: {
        usuarioId: userId,
        grupoId: group.id,
        perfilId: DEFAULT_IDS.adminPerfil,
      },
    })

    return group
  })
}

export async function updateGroupService(id: string, data: GroupPayload) {
  return prisma.grupo.update({
    where: { id },
    data: {
      name: data.name.trim(),
      description: data.description?.trim() ?? "",
    },
  })
}

export async function deleteGroupService(id: string) {
  return prisma.grupo.delete({ where: { id } })
}
