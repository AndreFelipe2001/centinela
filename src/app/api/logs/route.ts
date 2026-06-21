import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const logs = await prisma.log.findMany({ orderBy: { id: "desc" } })
  return NextResponse.json(logs)
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { flowId, flowName, mode, result: res, message, date } = await req.json()
  const log = await prisma.log.create({
    data: {
      flowId: flowId ?? null,
      flowName,
      mode,
      result: res,
      message: message ?? "",
      date,
    },
  })
  return NextResponse.json(log, { status: 201 })
}

export async function DELETE() {
  const { response } = await requireSession()
  if (response) return response

  await prisma.log.deleteMany()
  return NextResponse.json({ success: true })
}
