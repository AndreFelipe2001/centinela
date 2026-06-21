import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const { response } = await requireSession()
  if (response) return response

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
  const { response } = await requireSession()
  if (response) return response

  const { usuarioId, grupoId, perfilId } = await req.json()
  const asignacion = await prisma.asignacion.create({
    data: { usuarioId, grupoId, perfilId },
  })
  return NextResponse.json(asignacion, { status: 201 })
}
