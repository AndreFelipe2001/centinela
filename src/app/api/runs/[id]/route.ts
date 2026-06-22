import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { getScrapingRunDetailService } from "@/services/scraping-service"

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
  const run = await getScrapingRunDetailService(id)

  if (!run) {
    return NextResponse.json({ error: "Run not found" }, { status: 404 })
  }

  return NextResponse.json(run)
}
