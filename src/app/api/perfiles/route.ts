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
    await assertPermission(session, "sistema.perfiles")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page")) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20))
  const search = searchParams.get("search") || ""

  const where: Record<string, unknown> = {}
  if (search) {
    where.nombre = { contains: search, mode: "insensitive" }
  }

  const [data, total] = await Promise.all([
    prisma.perfil.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { nombre: "asc" },
    }),
    prisma.perfil.count({ where }),
  ])

  return NextResponse.json({ data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
}

export async function POST(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.perfiles")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { nombre, permisos } = await req.json()
  const perfil = await prisma.perfil.create({ data: { nombre, permisos } })
  return NextResponse.json(perfil, { status: 201 })
}
