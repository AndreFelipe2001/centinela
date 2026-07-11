import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertAdminUser } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page")) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20))
  const search = searchParams.get("search") || ""
  const isAdmin = session.user.isAdmin
  const asignaciones = isAdmin
    ? []
    : await prisma.asignacion.findMany({
        where: { usuarioId: session.user.id },
        select: { perfilId: true },
      })
  const perfilIds = [...new Set(asignaciones.map((asignacion) => asignacion.perfilId).filter(Boolean))]

  const where: Record<string, unknown> = {}
  if (!isAdmin) {
    where.id = { in: perfilIds }
  }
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
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { nombre, permisos } = await req.json()
  const perfil = await prisma.perfil.create({ data: { nombre, permisos } })
  return NextResponse.json(perfil, { status: 201 })
}
