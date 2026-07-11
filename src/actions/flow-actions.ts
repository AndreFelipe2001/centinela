"use server"

import { revalidatePath } from "next/cache"
import { requireActionUser } from "@/lib/action-auth"
import { assertGroupPermission, getAuthorizedGroupIdsForPermission } from "@/lib/server-permissions"
import {
  createFlowService,
  deleteFlowService,
  getFlowService,
  listFlowsService,
  listFlowVersionsService,
  restoreFlowConfigVersionService,
  saveFlowConfigVersionService,
  updateFlowService,
  type FlowPayload,
} from "@/services/flow-service"

function assertValidFlowPayload(data: FlowPayload) {
  if (!data.name.trim()) {
    throw new Error("El nombre del flujo es obligatorio")
  }

  if (!data.groupId.trim()) {
    throw new Error("El grupo del flujo es obligatorio")
  }

  if (data.defaultRunProfile && !["safe", "balanced", "aggressive"].includes(data.defaultRunProfile)) {
    throw new Error("El perfil por defecto del flujo no es valido")
  }

  if (data.defaultConcurrency !== undefined && (!Number.isInteger(data.defaultConcurrency) || data.defaultConcurrency <= 0)) {
    throw new Error("La concurrencia por defecto debe ser un entero positivo")
  }
}

async function getAuthorizedFlow(userId: string, flowId: string, permiso: string) {
  const flow = await getFlowService(flowId)

  if (!flow) {
    throw new Error("Flow not found")
  }

  if (!flow.groupId) {
    throw new Error("Flow without group")
  }

  await assertGroupPermission(userId, flow.groupId, permiso)
  return flow
}

export async function listFlowsAction(params?: { page?: number; pageSize?: number; search?: string }) {
  const user = await requireActionUser()
  if (user.isAdmin) {
    return listFlowsService(params)
  }

  const groupIds = await getAuthorizedGroupIdsForPermission(user.id, "flujos.ver")
  return listFlowsService({ ...params, groupIds })
}

export async function getFlowAction(id: string) {
  const user = await requireActionUser()
  return getAuthorizedFlow(user.id, id, "flujos.ver")
}

export async function listFlowVersionsAction(flowId: string) {
  const user = await requireActionUser()
  await getAuthorizedFlow(user.id, flowId, "flujos.ver")
  return listFlowVersionsService(flowId)
}

export async function createFlowAction(data: FlowPayload) {
  const user = await requireActionUser()
  assertValidFlowPayload(data)
  await assertGroupPermission(user.id, data.groupId, "flujos.crear")

  const flow = await createFlowService(data)
  revalidatePath("/")
  revalidatePath("/flows")
  revalidatePath(`/flows/${flow.id}`)
  return flow
}

export async function updateFlowAction(id: string, data: Partial<FlowPayload>) {
  const user = await requireActionUser()
  const currentFlow = await getAuthorizedFlow(user.id, id, "flujos.editar")

  if (data.groupId && data.groupId !== currentFlow.groupId) {
    await assertGroupPermission(user.id, data.groupId, "flujos.crear")
  }

  const flow = await updateFlowService(id, data)
  revalidatePath("/")
  revalidatePath("/flows")
  revalidatePath(`/flows/${id}`)
  return flow
}

export async function updateFlowConfigAction(id: string, config: Record<string, unknown>) {
  const user = await requireActionUser()
  await getAuthorizedFlow(user.id, id, "flujos.configurar")

  const flow = await saveFlowConfigVersionService(id, user.id, config)
  revalidatePath("/")
  revalidatePath("/flows")
  revalidatePath(`/flows/${id}`)
  return flow
}

export async function restoreFlowVersionAction(flowId: string, versionId: string) {
  const user = await requireActionUser()
  await getAuthorizedFlow(user.id, flowId, "flujos.configurar")

  const flow = await restoreFlowConfigVersionService(flowId, versionId)
  revalidatePath("/")
  revalidatePath("/flows")
  revalidatePath(`/flows/${flowId}`)
  return flow
}

export async function deleteFlowAction(id: string) {
  const user = await requireActionUser()
  await getAuthorizedFlow(user.id, id, "flujos.eliminar")

  await deleteFlowService(id)
  revalidatePath("/")
  revalidatePath("/flows")
  return { success: true }
}
