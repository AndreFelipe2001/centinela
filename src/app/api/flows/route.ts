import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const flows = await prisma.flow.findMany({ orderBy: { createdAt: "desc" } })
  return NextResponse.json(flows)
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { name, groupId, type, status, description, config } = await req.json()
  const flow = await prisma.flow.create({
    data: {
      name,
      groupId,
      type,
      status: status ?? "Borrador",
      description: description ?? "",
      config: config ?? undefined,
    },
  })
  return NextResponse.json(flow, { status: 201 })
}
