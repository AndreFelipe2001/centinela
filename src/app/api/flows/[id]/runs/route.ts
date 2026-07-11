import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertFlowPermission } from "@/lib/server-permissions"
import { deleteRunService, listScrapingRunsByFlowService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string }>
}

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  try {
    await assertFlowPermission(session.user.id, id, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const runs = await listScrapingRunsByFlowService(id)
  return NextResponse.json(runs)
}

export async function DELETE(request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  try {
    await assertFlowPermission(session.user.id, id, "ejecuciones.eliminar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { ids } = await request.json() as { ids: string[] }

  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Se requieren IDs de runs para eliminar." }, { status: 400 })
  }

  for (const runId of ids) {
    await deleteRunService(runId)
  }

  return NextResponse.json({ success: true })
}
