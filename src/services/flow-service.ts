import "server-only"
import { Prisma, type Flow, type FlowConfigVersion } from "@prisma/client"
import { createSampleFlowConfig } from "@/lib/flow-config"
import { prisma } from "@/lib/prisma"

export type FlowPayload = {
  name: string
  groupId: string
  type: string
  status?: string
  description?: string
  defaultRunProfile?: string
  defaultConcurrency?: number
  config?: Record<string, unknown> | null
}

type FlowVersionDto = {
  id: string
  flowId: string
  versionNumber: number
  config: Record<string, unknown>
  createdAt: string
  createdByUserName: string | null
}

function toFlowDto(flow: Flow) {
  return {
    ...flow,
    groupId: flow.groupId ?? "",
    config: (flow.config as Record<string, unknown> | null) ?? null,
    createdAt: flow.createdAt.toISOString(),
  }
}

function toFlowVersionDto(
  version: FlowConfigVersion & { createdByUser: { name: string } | null }
): FlowVersionDto {
  return {
    id: version.id,
    flowId: version.flowId,
    versionNumber: version.versionNumber,
    config: version.config as Record<string, unknown>,
    createdAt: version.createdAt.toISOString(),
    createdByUserName: version.createdByUser?.name ?? null,
  }
}

function toPrismaJson(
  value: Record<string, unknown> | null | undefined
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput | undefined {
  if (value === undefined) {
    return undefined
  }

  if (value === null) {
    return Prisma.JsonNull
  }

  return value as Prisma.InputJsonValue
}

function getFlowVersionDelegate() {
  const client = prisma as typeof prisma & {
    flowConfigVersion?: {
      findMany: (...args: unknown[]) => Promise<unknown>
      findFirst: (...args: unknown[]) => Promise<unknown>
      create: (...args: unknown[]) => Promise<unknown>
    }
  }

  return client.flowConfigVersion
}

export async function listFlowsService(params?: { page?: number; pageSize?: number; search?: string }) {
  if (!params) {
    const flows = await prisma.flow.findMany({ orderBy: { createdAt: "desc" } })
    return flows.map(toFlowDto)
  }

  const page = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, params.pageSize ?? 20))
  const search = params.search || ""

  const where: Record<string, unknown> = {}
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { type: { contains: search, mode: "insensitive" } },
      { status: { contains: search, mode: "insensitive" } },
    ]
  }

  const [flows, total] = await Promise.all([
    prisma.flow.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
    }),
    prisma.flow.count({ where }),
  ])

  return { data: flows.map(toFlowDto), total, page, pageSize, totalPages: Math.ceil(total / pageSize) }
}

export async function getFlowService(id: string) {
  const flow = await prisma.flow.findUnique({ where: { id } })

  if (!flow) {
    return null
  }

  return toFlowDto(flow)
}

export async function createFlowService(data: FlowPayload) {
  const normalizedName = data.name.trim()
  const normalizedType = data.type.trim()
  const normalizedStatus = data.status?.trim() || "Borrador"
  const flow = await prisma.flow.create({
    data: {
      name: normalizedName,
      groupId: data.groupId,
      type: normalizedType,
      status: normalizedStatus,
      description: data.description?.trim() ?? "",
      defaultRunProfile: data.defaultRunProfile?.trim() || "balanced",
      defaultConcurrency: Math.max(1, data.defaultConcurrency ?? 1),
      config: toPrismaJson(
        data.config ?? createSampleFlowConfig({
          id: "workflow-compact-template",
          name: normalizedName,
          type: normalizedType,
          status: normalizedStatus,
        })
      ),
    },
  })

  return toFlowDto(flow)
}

export async function updateFlowService(id: string, data: Partial<FlowPayload>) {
  const flow = await prisma.flow.update({
    where: { id },
    data: {
      ...(data.name !== undefined ? { name: data.name.trim() } : {}),
      ...(data.groupId !== undefined ? { groupId: data.groupId } : {}),
      ...(data.type !== undefined ? { type: data.type.trim() } : {}),
      ...(data.status !== undefined ? { status: data.status.trim() } : {}),
      ...(data.description !== undefined ? { description: data.description.trim() } : {}),
      ...(data.defaultRunProfile !== undefined ? { defaultRunProfile: data.defaultRunProfile.trim() || "balanced" } : {}),
      ...(data.defaultConcurrency !== undefined ? { defaultConcurrency: Math.max(1, data.defaultConcurrency) } : {}),
      ...(data.config !== undefined ? { config: toPrismaJson(data.config) } : {}),
    },
  })

  return toFlowDto(flow)
}

export async function deleteFlowService(id: string) {
  await prisma.flow.delete({ where: { id } })
}

export async function listFlowVersionsService(flowId: string) {
  const flowConfigVersion = getFlowVersionDelegate()

  if (!flowConfigVersion) {
    return []
  }

  const versions = await flowConfigVersion.findMany({
    where: { flowId },
    include: {
      createdByUser: {
        select: { name: true },
      },
    },
    orderBy: { versionNumber: "desc" },
  })

  return versions.map(toFlowVersionDto)
}

export async function saveFlowConfigVersionService(
  flowId: string,
  userId: string,
  config: Record<string, unknown>
) {
  const flowConfigVersion = getFlowVersionDelegate()

  if (!flowConfigVersion) {
    throw new Error("El modelo de versiones no esta disponible todavia. Reinicia el servidor de desarrollo.")
  }

  return prisma.$transaction(async (tx) => {
    const latestVersion = await tx.flowConfigVersion.findFirst({
      where: { flowId },
      orderBy: { versionNumber: "desc" },
      select: { versionNumber: true },
    })

    const flow = await tx.flow.update({
      where: { id: flowId },
      data: {
        config: toPrismaJson(config),
      },
    })

    await tx.flowConfigVersion.create({
      data: {
        flowId,
        versionNumber: (latestVersion?.versionNumber ?? 0) + 1,
        config: toPrismaJson(config) as Prisma.InputJsonValue,
        createdByUserId: userId,
      },
    })

    return toFlowDto(flow)
  })
}

export async function restoreFlowConfigVersionService(flowId: string, versionId: string) {
  const flowConfigVersion = getFlowVersionDelegate()

  if (!flowConfigVersion) {
    throw new Error("El modelo de versiones no esta disponible todavia. Reinicia el servidor de desarrollo.")
  }

  return prisma.$transaction(async (tx) => {
    const version = await tx.flowConfigVersion.findFirst({
      where: { id: versionId, flowId },
    })

    if (!version) {
      throw new Error("Version not found")
    }

    const flow = await tx.flow.update({
      where: { id: flowId },
      data: {
        config: version.config as Prisma.InputJsonValue,
      },
    })

    return toFlowDto(flow)
  })
}
