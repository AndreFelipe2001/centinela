import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertRunPermission } from "@/lib/server-permissions"
import { getRunArtifactForDownloadService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; runId: string; artifactId: string }>
}

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { runId, artifactId } = await context.params
  try {
    await assertRunPermission(session.user.id, runId, "artifacts.descargar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const payload = await getRunArtifactForDownloadService(runId, artifactId)
  if (!payload) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 })
  }

  return new NextResponse(payload.bytes, {
    headers: {
      "Content-Type": payload.contentType,
      "Content-Disposition": `attachment; filename="${payload.filename}"`,
    },
  })
}
