import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { assertGroupPermission, getAuthorizedGroupIdsForPermission, isAdminUser } from "@/lib/server-permissions"

export async function GET() {
  const { session, response } = await requireSession()
  if (response) return response

  const admin = await isAdminUser(session.user.id)
  const where = admin
    ? undefined
    : {
        groupId: {
          in: await getAuthorizedGroupIdsForPermission(session.user.id, "flujos.ver"),
        },
      }

  const flows = await prisma.flow.findMany({ where, orderBy: { createdAt: "desc" } })
  return NextResponse.json(flows)
}

export async function POST(req: Request) {
  const { session, response } = await requireSession()
  if (response) return response

  const { name, groupId, status, description, config } = await req.json()
  await assertGroupPermission(session.user.id, groupId, "flujos.crear")
  const flow = await prisma.flow.create({
    data: {
      name,
      groupId,
      status: status ?? "Borrador",
      description: description ?? "",
      config: config ?? undefined,
    },
  })
  return NextResponse.json(flow, { status: 201 })
}
