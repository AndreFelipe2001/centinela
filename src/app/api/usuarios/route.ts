import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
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
    await assertPermission(session, "sistema.usuarios")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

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
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.usuarios")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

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
