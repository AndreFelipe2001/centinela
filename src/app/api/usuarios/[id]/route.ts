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

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.usuarios")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  try {
    const { id } = await params
    const { nombre, email, password, asignaciones } = await req.json()
    const normalizedAssignments = normalizeAssignments(asignaciones)

    const usuario = await prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id },
        data: {
          name: nombre,
          email,
          ...(password ? { password: await bcrypt.hash(password, 10) } : {}),
        },
        select: { id: true, name: true, email: true },
      })

      await tx.asignacion.deleteMany({
        where: { usuarioId: id },
      })

      if (normalizedAssignments.length > 0) {
        await tx.asignacion.createMany({
          data: normalizedAssignments.map((assignment) => ({
            usuarioId: id,
            grupoId: assignment.grupoId,
            perfilId: assignment.perfilId,
          })),
        })
      }

      return updatedUser
    })

    return NextResponse.json({ id: usuario.id, nombre: usuario.name, email: usuario.email })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No fue posible actualizar el usuario.",
      },
      { status: 400 }
    )
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession()
  if (response) return response
  try {
    await assertPermission(session, "sistema.usuarios")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  await prisma.user.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
