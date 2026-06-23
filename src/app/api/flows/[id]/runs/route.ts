import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { deleteRunService, listScrapingRunsByFlowService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string }>
}

async function assertPermission(session: { user: { id: string } }, permiso: string) {
  await assertGlobalPermission(session.user.id, permiso)
}

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertPermission(session, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await context.params
  const runs = await listScrapingRunsByFlowService(id)
  return NextResponse.json(runs)
}

export async function DELETE(request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertPermission(session, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await context.params
  const { ids } = await request.json() as { ids: string[] }

  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "Se requieren IDs de runs para eliminar." }, { status: 400 })
  }

  for (const runId of ids) {
    await deleteRunService(runId)
  }

  return NextResponse.json({ success: true })
}
