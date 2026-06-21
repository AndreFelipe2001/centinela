import "server-only"
import { auth } from "@/lib/auth"
import { ensureSystemInitialized } from "@/lib/system-init"

export async function requireActionUser() {
  await ensureSystemInitialized()

  const session = await auth()
  const userId = session?.user?.id

  if (!userId) {
    throw new Error("Unauthorized")
  }

  return userId
}
