import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  const { nombre, email, password } = await req.json()
  const usuario = await prisma.user.update({
    where: { id },
    data: {
      name: nombre,
      email,
      ...(password ? { password: await bcrypt.hash(password, 10) } : {}),
    },
    select: { id: true, name: true, email: true },
  })

  return NextResponse.json({ id: usuario.id, nombre: usuario.name, email: usuario.email })
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  await prisma.user.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
