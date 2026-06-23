import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGlobalPermission } from "@/lib/server-permissions"
import { getRunArtifactForDownloadService } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string; artifactId: string }>
}

async function assertPermission(session: { user: { id: string } }, permiso: string) {
  await assertGlobalPermission(session.user.id, permiso)
}

function buildContentDisposition(filename: string) {
  const safeFilename = filename.replace(/["\r\n]/g, "_")
  return `attachment; filename="${safeFilename}"`
}

export async function GET(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertPermission(session, "ejecuciones.ver")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id, artifactId } = await context.params
  const artifact = await getRunArtifactForDownloadService(id, artifactId)

  if (!artifact) {
    return NextResponse.json({ error: "Artifact not found" }, { status: 404 })
  }

  return new NextResponse(artifact.bytes, {
    status: 200,
    headers: {
      "Content-Type": artifact.contentType || "application/octet-stream",
      "Content-Disposition": buildContentDisposition(artifact.filename),
      "Cache-Control": "private, no-store",
    },
  })
}
