import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertRunPermission } from "@/lib/server-permissions"
import { deleteRunService, getScrapingRunDetailService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; runId: string }>
}

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { runId } = await context.params
  try {
    await assertRunPermission(session.user.id, runId, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const run = await getScrapingRunDetailService(runId)

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 })
  }

  return NextResponse.json(run)
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { runId } = await context.params
  try {
    await assertRunPermission(session.user.id, runId, "ejecuciones.eliminar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await deleteRunService(runId)

  return NextResponse.json({ success: true })
}
