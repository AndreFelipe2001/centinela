import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { listScrapingRunsService } from "@/services/scraping-service"

async function assertPermission(session: { user: { id: string } }, permiso: string) {
  await assertGlobalPermission(session.user.id, permiso)
}

export async function GET() {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertPermission(session, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const runs = await listScrapingRunsService()
  return NextResponse.json(runs)
}
