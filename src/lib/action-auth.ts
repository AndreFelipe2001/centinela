import "server-only"
import { auth } from "@/lib/auth"

export async function requireActionUser() {
  const session = await auth()
  const user = session?.user
  const userId = user?.id

  if (!userId) {
    throw new Error("Unauthorized")
  }

  return {
    id: userId,
    isAdmin: Boolean(user?.isAdmin),
  }
}
