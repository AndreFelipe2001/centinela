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

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.perfiles")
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
    await assertPermission(session, "sistema.perfiles")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  await prisma.perfil.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
