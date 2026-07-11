"use server"

import { revalidatePath } from "next/cache"
import { requireActionUser } from "@/lib/action-auth"
import { assertAdminUser, getAssignedGroupIds } from "@/lib/server-permissions"
import {
  createGroupForUserService,
  deleteGroupService,
  listGroupsService,
  updateGroupService,
  type GroupPayload,
} from "@/services/group-service"

import { Prisma } from "@prisma/client"

function assertValidGroupPayload(data: GroupPayload) {
  if (!data.name.trim()) {
    throw new Error("El nombre del grupo es obligatorio")
  }
}

function isUniqueConstraintError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
}

export async function listGroupsAction(params?: { page?: number; pageSize?: number; search?: string }) {
  const user = await requireActionUser()
  if (user.isAdmin) {
    return listGroupsService(params)
  }

  const groupIds = await getAssignedGroupIds(user.id)
  return listGroupsService({ ...params, groupIds })
}

export async function createGroupAction(data: GroupPayload) {
  const user = await requireActionUser()
  await assertAdminUser(user.id)
  assertValidGroupPayload(data)

  let group
  try {
    group = await createGroupForUserService(user.id, data)
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new Error("Ya existe un grupo con ese nombre")
    }
    throw err
  }
  revalidatePath("/")
  revalidatePath("/groups")
  return group
}

export async function updateGroupAction(id: string, data: GroupPayload) {
  const user = await requireActionUser()
  await assertAdminUser(user.id)
  assertValidGroupPayload(data)

  let group
  try {
    group = await updateGroupService(id, data)
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      throw new Error("Ya existe un grupo con ese nombre")
    }
    throw err
  }
  revalidatePath("/")
  revalidatePath("/groups")
  return group
}

export async function deleteGroupAction(id: string) {
  const user = await requireActionUser()
  await assertAdminUser(user.id)

  await deleteGroupService(id)
  revalidatePath("/")
  revalidatePath("/groups")
  return { success: true }
}
