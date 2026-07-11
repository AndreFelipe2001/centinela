import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { assertFlowPermission, assertGroupPermission } from "@/lib/server-permissions"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await params
  const { name, groupId, status, description, config } = await req.json()
  const currentFlow = await assertFlowPermission(session.user.id, id, "flujos.editar")

  if (groupId && groupId !== currentFlow.groupId) {
    await assertGroupPermission(session.user.id, groupId, "flujos.crear")
  }

  const flow = await prisma.flow.update({
    where: { id },
    data: {
      name,
      groupId,
      status,
      description,
      config: config ?? undefined,
    },
  })
  return NextResponse.json(flow)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await params
  await assertFlowPermission(session.user.id, id, "flujos.eliminar")
  await prisma.flow.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
