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

type AssignmentInput = {
  grupoId: string
  perfilId: string
}

function normalizeAssignments(input: unknown): AssignmentInput[] {
  if (!Array.isArray(input)) {
    return []
  }

  const normalized = input
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null
      }

      const grupoId = typeof (item as { grupoId?: unknown }).grupoId === "string"
        ? (item as { grupoId: string }).grupoId.trim()
        : ""
      const perfilId = typeof (item as { perfilId?: unknown }).perfilId === "string"
        ? (item as { perfilId: string }).perfilId.trim()
        : ""

      if (!grupoId || !perfilId) {
        return null
      }

      return { grupoId, perfilId }
    })
    .filter((item): item is AssignmentInput => item !== null)

  const uniqueGroupIds = new Set(normalized.map((assignment) => assignment.grupoId))
  if (uniqueGroupIds.size !== normalized.length) {
    throw new Error("No puedes repetir el mismo grupo en las asignaciones.")
  }

  return normalized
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

  try {
    const { nombre, email, password, asignaciones } = await req.json()
    const normalizedAssignments = normalizeAssignments(asignaciones)

    const usuario = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          name: nombre,
          email,
          password: await bcrypt.hash(password, 10),
        },
        select: { id: true, name: true, email: true },
      })

      if (normalizedAssignments.length > 0) {
        await tx.asignacion.createMany({
          data: normalizedAssignments.map((assignment) => ({
            usuarioId: createdUser.id,
            grupoId: assignment.grupoId,
            perfilId: assignment.perfilId,
          })),
        })
      }

      return createdUser
    })

    return NextResponse.json({ id: usuario.id, nombre: usuario.name, email: usuario.email }, { status: 201 })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No fue posible crear el usuario.",
      },
      { status: 400 }
    )
  }
}
