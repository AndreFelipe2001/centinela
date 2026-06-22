import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGroupPermission } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"
import { executeDebugFlowRun } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string }>
}

function formatExecutionError(error: unknown) {
  if (!(error instanceof Error)) {
    return "Error desconocido durante la depuracion"
  }

  if (error.name === "TimeoutError" || error.message.includes("Timeout")) {
    return `El sitio destino no respondio a tiempo. ${error.message}`
  }

  return error.message
}

export async function POST(_request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  const flow = await prisma.flow.findUnique({ where: { id } })

  if (!flow?.groupId) {
    return NextResponse.json({ error: "Flow not found" }, { status: 404 })
  }

  try {
    await assertGroupPermission(session.user.id, flow.groupId, "flujos.ejecutar")
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  if (!flow.config) {
    return NextResponse.json({ error: "El flujo no tiene configuracion JSON para ejecutar." }, { status: 400 })
  }

  try {
    const result = await executeDebugFlowRun(flow)
    return NextResponse.json(result, { status: 200 })
  } catch (error) {
    return NextResponse.json({ error: formatExecutionError(error) }, { status: 500 })
  }
}
