import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertResourcePermission } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await params
  try {
    await assertResourcePermission(session.user.id, id, "recursos.ver", { mode: "any" })
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const resource = await prisma.resource.findUnique({
    where: { id },
    include: { groups: { select: { id: true } } },
  })
  if (!resource) {
    return NextResponse.json({ error: "Recurso no encontrado" }, { status: 404 })
  }

  return NextResponse.json({ ...resource, groupIds: resource.groups.map((g) => g.id) })
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await params
  const body = await req.json()
  const nextGroupIds = Array.isArray(body.groupIds)
    ? body.groupIds.filter((groupId: unknown): groupId is string => typeof groupId === "string" && groupId.trim().length > 0)
    : undefined

  try {
    await assertResourcePermission(session.user.id, id, "recursos.editar", {
      mode: "all",
      nextGroupIds,
    })
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const data: Record<string, unknown> = {}

  if (body.name !== undefined) data.name = body.name
  if (body.description !== undefined) data.description = body.description
  if (body.type !== undefined) data.type = body.type
  if (body.type === "template") {
    data.templateUrl = body.templateUrl ?? null
    data.param = body.param ?? null
  } else {
    data.templateUrl = null
    data.param = null
  }
  if (body.values !== undefined) data.values = body.values

  const resource = await prisma.resource.update({
    where: { id },
    data: {
      ...data,
      groups: nextGroupIds !== undefined
        ? { set: nextGroupIds.map((gid: string) => ({ id: gid })) }
        : undefined,
    },
    include: { groups: { select: { id: true } } },
  })

  return NextResponse.json({ ...resource, groupIds: resource.groups.map((g) => g.id) })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await params
  try {
    await assertResourcePermission(session.user.id, id, "recursos.eliminar", { mode: "all" })
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await prisma.resource.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
