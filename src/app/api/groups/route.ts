import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"

async function assertPermission(session: { user: { id: string } }, permiso: string) {
  try {
    await assertGlobalPermission(session.user.id, permiso)
  } catch {
    throw new Error("Forbidden")
  }
}

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const groups = await prisma.grupo.findMany({ orderBy: { name: "asc" } })
  return NextResponse.json(groups)
}

export async function POST(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.asignaciones")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { name, description } = await req.json()
  try {
    const group = await prisma.grupo.create({ data: { name, description: description ?? "" } })
    return NextResponse.json(group, { status: 201 })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return NextResponse.json({ error: "Ya existe un grupo con ese nombre" }, { status: 409 })
    }
    throw err
  }
}
