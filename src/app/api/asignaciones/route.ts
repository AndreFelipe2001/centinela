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

export async function GET(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.asignaciones")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page")) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20))

  const [data, total] = await Promise.all([
    prisma.asignacion.findMany({
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.asignacion.count(),
  ])

  return NextResponse.json({ data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
}

export async function POST(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.asignaciones")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { usuarioId, grupoId, perfilId } = await req.json()
  const asignacion = await prisma.asignacion.create({
    data: { usuarioId, grupoId, perfilId },
  })
  return NextResponse.json(asignacion, { status: 201 })
}
