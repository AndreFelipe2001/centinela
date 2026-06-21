import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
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
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ]
  }

  const [usuarios, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true },
    }),
    prisma.user.count({ where }),
  ])

  return NextResponse.json({
    data: usuarios.map((usuario: { id: string; name: string; email: string }) => ({
      id: usuario.id,
      nombre: usuario.name,
      email: usuario.email,
    })),
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  })
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { nombre, email, password } = await req.json()
  const usuario = await prisma.user.create({
    data: {
      name: nombre,
      email,
      password: await bcrypt.hash(password, 10),
    },
    select: { id: true, name: true, email: true },
  })

  return NextResponse.json({ id: usuario.id, nombre: usuario.name, email: usuario.email }, { status: 201 })
}
