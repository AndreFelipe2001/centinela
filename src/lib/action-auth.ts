import "server-only"
import { auth } from "@/lib/auth"

export async function requireActionUser() {
  const session = await auth()
  const userId = session?.user?.id

  if (!userId) {
    throw new Error("Unauthorized")
  }

  return userId
}
