import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { deleteRunService, getScrapingRunDetailService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; runId: string }>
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

  const { runId } = await context.params
  const run = await getScrapingRunDetailService(runId)

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 })
  }

  return NextResponse.json(run)
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertPermission(session, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { runId } = await context.params
  await deleteRunService(runId)

  return NextResponse.json({ success: true })
}
