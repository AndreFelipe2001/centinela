import { redirect } from "next/navigation"
import { LoginForm } from "@/components/login-form"
import { auth } from "@/lib/auth"
import { ensureSystemInitialized } from "@/lib/system-init"

interface LoginPageProps {
  searchParams?: Promise<{ callbackUrl?: string }>
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  await ensureSystemInitialized()

  const session = await auth()

  if (session?.user) {
    redirect("/")
  }

  const params = await searchParams
  const callbackUrl = params?.callbackUrl && params.callbackUrl.startsWith("/") ? params.callbackUrl : "/"

  return <LoginForm callbackUrl={callbackUrl} />
}
