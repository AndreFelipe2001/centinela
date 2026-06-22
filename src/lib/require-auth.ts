import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"

export async function requireAuth(callbackUrl: string) {
  const session = await auth()

  if (!session?.user) {
    if (callbackUrl === "/") {
      redirect("/login")
    }

    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  return session
}
