import "server-only"
import { prisma } from "@/lib/prisma"
import { DEFAULT_IDS } from "@/lib/system-defaults"

export type GroupPayload = {
  name: string
  description?: string
}

export async function listGroupsService() {
  return prisma.grupo.findMany({ orderBy: { name: "asc" } })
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
