import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { ensureSystemInitialized } from "@/lib/system-init"

export async function requireAuth(callbackUrl: string) {
  await ensureSystemInitialized()

  const session = await auth()

  if (!session?.user) {
    if (callbackUrl === "/") {
      redirect("/login")
    }

    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  return session
}
