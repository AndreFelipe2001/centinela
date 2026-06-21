import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const groups = await prisma.grupo.findMany({ orderBy: { name: "asc" } })
  return NextResponse.json(groups)
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { name, description } = await req.json()
  const group = await prisma.grupo.create({ data: { name, description: description ?? "" } })
  return NextResponse.json(group, { status: 201 })
}
