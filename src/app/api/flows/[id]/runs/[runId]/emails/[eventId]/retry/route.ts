import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertRunPermission } from "@/lib/server-permissions"
import { retryRunEmailDeliveryService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; runId: string; eventId: string }>
}

export async function POST(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { runId, eventId } = await context.params
  try {
    await assertRunPermission(session.user.id, runId, "ejecuciones.reintentar_email")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  try {
    const { attempts, status } = await retryRunEmailDeliveryService(runId, eventId)
    return NextResponse.json({ runId, eventId, attempts, status })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error al reenviar el email"
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
