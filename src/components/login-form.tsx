"use client"

import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { toast } from "sonner"
import { normalizeRedirectTarget } from "@/lib/app-url"

interface LoginFormProps {
  callbackUrl: string
}

export function LoginForm({ callbackUrl }: LoginFormProps) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
      callbackUrl,
    })

    setLoading(false)

    if (!result || result.error) {
      toast.error("No fue posible iniciar sesion", {
        description: "Verifica tu correo y contrasena e intenta nuevamente.",
      })
      return
    }

    toast.success("Sesion iniciada", {
      description: "Redirigiendo al sistema.",
    })
    router.replace(normalizeRedirectTarget(result.url, callbackUrl))
    router.refresh()
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-gradient-to-br from-[#0a1a12] to-[#1a2f22] p-4">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-sm">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-xl bg-gradient-to-br from-[#5ba66f] to-[#d0b96f] text-xl font-black text-[#102219]">
            C
          </div>
          <h1 className="text-2xl font-bold text-white">Centinela</h1>
          <p className="mt-1 text-sm text-white/60">Inicia sesion para continuar</p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium text-white/80">
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@flowdesk.com"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/30 focus:border-[#5ba66f] focus:outline-none"
              required
            />
          </label>

          <label className="grid gap-1.5 text-sm font-medium text-white/80">
            Contrasena
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="********"
              className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-white placeholder:text-white/30 focus:border-[#5ba66f] focus:outline-none"
              required
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full rounded-xl bg-gradient-to-r from-[#5ba66f] to-[#d0b96f] px-4 py-2.5 font-bold text-[#102219] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {loading ? "Iniciando sesion..." : "Iniciar sesion"}
          </button>
        </form>
      </div>
    </div>
  )
}
