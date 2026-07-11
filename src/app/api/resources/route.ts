import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGroupPermissions, getAuthorizedGroupIdsForPermission, isAdminUser } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page")) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20))
  const search = searchParams.get("search") || ""
  const admin = await isAdminUser(session.user.id)
  const visibleGroupIds = admin ? [] : await getAuthorizedGroupIdsForPermission(session.user.id, "recursos.ver")

  if (!admin && visibleGroupIds.length === 0) {
    return NextResponse.json({ data: [], total: 0, page, pageSize, totalPages: 0 })
  }

  const where: Record<string, unknown> = {}
  if (!admin) {
    where.groups = {
      some: {
        id: {
          in: visibleGroupIds,
        },
      },
    }
  }
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { description: { contains: search, mode: "insensitive" } },
      { type: { contains: search, mode: "insensitive" } },
    ]
  }

  const [data, total] = await Promise.all([
    prisma.resource.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      include: { groups: { select: { id: true } } },
    }),
    prisma.resource.count({ where }),
  ])

  const mapped = data.map((r) => ({
    ...r,
    groupIds: r.groups.map((g) => g.id),
  }))

  return NextResponse.json({ data: mapped, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
}

export async function POST(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response

  const { name, description, type, templateUrl, param, values, groupIds } = await req.json()
  const normalizedGroupIds = Array.isArray(groupIds)
    ? groupIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
    : []

  try {
    await assertGroupPermissions(session.user.id, normalizedGroupIds, "recursos.crear", { requireAll: true })
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const resource = await prisma.resource.create({
    data: {
      name,
      description: description ?? "",
      type,
      templateUrl: type === "template" ? templateUrl : null,
      param: type === "template" ? param : null,
      values: values ?? [],
      groups: { connect: normalizedGroupIds.map((id) => ({ id })) },
    },
    include: { groups: { select: { id: true } } },
  })

  return NextResponse.json({ ...resource, groupIds: resource.groups.map((g) => g.id) }, { status: 201 })
}
