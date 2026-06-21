"use server"

import { revalidatePath } from "next/cache"
import { requireActionUser } from "@/lib/action-auth"
import { assertGlobalPermission, assertGroupPermission } from "@/lib/server-permissions"
import {
  createGroupForUserService,
  deleteGroupService,
  listGroupsService,
  updateGroupService,
  type GroupPayload,
} from "@/services/group-service"

function assertValidGroupPayload(data: GroupPayload) {
  if (!data.name.trim()) {
    throw new Error("El nombre del grupo es obligatorio")
  }
}

export async function listGroupsAction(params?: { page?: number; pageSize?: number; search?: string }) {
  await requireActionUser()
  return listGroupsService(params)
}

export async function createGroupAction(data: GroupPayload) {
  const userId = await requireActionUser()
  await assertGlobalPermission(userId, "sistema.asignaciones")
  assertValidGroupPayload(data)

  const group = await createGroupForUserService(userId, data)
  revalidatePath("/")
  revalidatePath("/groups")
  return group
}

export async function updateGroupAction(id: string, data: GroupPayload) {
  const userId = await requireActionUser()
  await assertGroupPermission(userId, id, "grupos.editar")
  assertValidGroupPayload(data)

  const group = await updateGroupService(id, data)
  revalidatePath("/")
  revalidatePath("/groups")
  return group
}

export async function deleteGroupAction(id: string) {
  const userId = await requireActionUser()
  await assertGroupPermission(userId, id, "grupos.editar")

  await deleteGroupService(id)
  revalidatePath("/")
  revalidatePath("/groups")
  return { success: true }
}
