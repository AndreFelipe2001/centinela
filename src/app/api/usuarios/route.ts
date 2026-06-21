import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const usuarios = await prisma.user.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, email: true },
  })

  return NextResponse.json(
    usuarios.map((usuario: { id: string; name: string; email: string }) => ({
      id: usuario.id,
      nombre: usuario.name,
      email: usuario.email,
    }))
  )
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
