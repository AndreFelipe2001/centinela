import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const asignaciones = await prisma.asignacion.findMany()
  return NextResponse.json(asignaciones)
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
