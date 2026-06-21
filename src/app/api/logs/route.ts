import { NextResponse } from "next/server"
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
    await assertPermission(session, "ejecuciones.ver")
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
      { flowName: { contains: search, mode: "insensitive" } },
      { message: { contains: search, mode: "insensitive" } },
      { result: { contains: search, mode: "insensitive" } },
      { mode: { contains: search, mode: "insensitive" } },
    ]
  }

  const [data, total] = await Promise.all([
    prisma.log.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { id: "desc" },
    }),
    prisma.log.count({ where }),
  ])

  return NextResponse.json({ data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { flowId, flowName, mode, result: res, message, date } = await req.json()
  const log = await prisma.log.create({
    data: {
      flowId: flowId ?? null,
      flowName,
      mode,
      result: res,
      message: message ?? "",
      date,
    },
  })
  return NextResponse.json(log, { status: 201 })
}

export async function DELETE() {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "ejecuciones.limpiar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await prisma.log.deleteMany()
  return NextResponse.json({ success: true })
}
