import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { assertAdminUser } from "@/lib/server-permissions"
import { ensureSystemInitialized } from "@/lib/system-init"

export async function POST() {
  const { session, response } = await requireSession()
  if (response) return response

  try {
    await assertAdminUser(session.user.id)
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await ensureSystemInitialized()

  return NextResponse.json({ success: true })
}
