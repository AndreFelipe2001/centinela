import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertAdminUser } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  const { nombre, permisos } = await req.json()
  const perfil = await prisma.perfil.update({ where: { id }, data: { nombre, permisos } })
  return NextResponse.json(perfil)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  await prisma.perfil.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
