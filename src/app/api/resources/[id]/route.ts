import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

async function assertPermission(session: { user: { id: string } }, permiso: string) {
  try {
    await assertGlobalPermission(session.user.id, permiso)
  } catch {
    throw new Error("Forbidden")
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "recursos.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params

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
  try {
    await assertPermission(session, "recursos.editar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  const body = await req.json()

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
      groups: body.groupIds !== undefined
        ? { set: body.groupIds.map((gid: string) => ({ id: gid })) }
        : undefined,
    },
    include: { groups: { select: { id: true } } },
  })

  return NextResponse.json({ ...resource, groupIds: resource.groups.map((g) => g.id) })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "recursos.editar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params

  await prisma.resource.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
