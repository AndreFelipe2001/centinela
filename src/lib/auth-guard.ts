import { NextResponse } from "next/server"
import type { Session } from "next-auth"
import { auth } from "@/lib/auth"
import { ensureSystemInitialized } from "@/lib/system-init"

export async function requireSession(): Promise<
  { session: Session; response: null } | { session: null; response: NextResponse }
> {
  await ensureSystemInitialized()

  const session = await auth()

  if (!session?.user?.id) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    }
  }

  return { session, response: null }
}
