import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const { response } = await requireSession()
  if (response) return response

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
  const { response } = await requireSession()
  if (response) return response

  const { nombre, permisos } = await req.json()
  const perfil = await prisma.perfil.create({ data: { nombre, permisos } })
  return NextResponse.json(perfil, { status: 201 })
}
