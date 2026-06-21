import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { ensureSystemInitialized } from "@/lib/system-init"

export async function POST() {
  const { response } = await requireSession()
  if (response) return response

  await ensureSystemInitialized()

  return NextResponse.json({ success: true })
}
