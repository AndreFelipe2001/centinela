import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"
import { assertGroupPermission } from "@/lib/server-permissions"
import { retryRunEmailDeliveryService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; eventId: string }>
}

export async function POST(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id, eventId } = await context.params

  const run = await prisma.scrapingRun.findUnique({
    where: { id },
    include: {
      flow: {
        select: {
          groupId: true,
        },
      },
    },
  })

  if (!run?.flow?.groupId) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 })
  }

  try {
    await assertGroupPermission(session.user.id, run.flow.groupId, "flujos.ejecutar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  try {
    const result = await retryRunEmailDeliveryService(id, eventId)
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "No fue posible reenviar el correo.",
      },
      { status: 400 }
    )
  }
}
