import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertGroupPermission } from "@/lib/server-permissions"
import { prisma } from "@/lib/prisma"
import { executeFlowRun } from "@/services/scraping-service"

type RouteContext = {
  params: Promise<{ id: string }>
}

function formatExecutionError(error: unknown) {
  if (!(error instanceof Error)) {
    return "Error desconocido durante la ejecucion"
  }

  if (error.name === "TimeoutError" || error.message.includes("Timeout")) {
    return `El sitio destino no respondio a tiempo. ${error.message}`
  }

  return error.message
}

export async function POST(request: Request, context: RouteContext) {
  const { session, response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  const input = await request.json()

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

  const payload = {
    flowId: id,
    mode: input.mode ?? "flat",
    profile: flow.defaultRunProfile,
    concurrency: input.mode === "flat" ? flow.defaultConcurrency : undefined,
  }

  try {
    const execution = await executeFlowRun(flow, payload)
    return NextResponse.json(
      { result: execution.extractionResult, outputFiles: execution.outputFiles },
      { status: 200 }
    )
  } catch (error) {
    const message = formatExecutionError(error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
