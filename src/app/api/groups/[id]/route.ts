import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  const { name, description } = await req.json()
  const group = await prisma.grupo.update({ where: { id }, data: { name, description: description ?? "" } })
  return NextResponse.json(group)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  await prisma.grupo.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
