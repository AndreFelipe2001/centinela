import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const perfiles = await prisma.perfil.findMany({ orderBy: { nombre: "asc" } })
  return NextResponse.json(perfiles)
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { nombre, permisos } = await req.json()
  const perfil = await prisma.perfil.create({ data: { nombre, permisos } })
  return NextResponse.json(perfil, { status: 201 })
}
