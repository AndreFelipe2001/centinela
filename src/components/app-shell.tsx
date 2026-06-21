"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import {
  Activity,
  Calendar,
  Database,
  GitBranch,
  LayoutDashboard,
  Mail,
  Settings,
  Users,
} from "lucide-react"
import { useAsignaciones, usePerfiles } from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  permiso: string | null
}

const navSections: { section: string; items: NavItem[] }[] = [
  {
    section: "General",
    items: [{ href: "/", label: "Panel general", icon: LayoutDashboard, permiso: null }],
  },
  {
    section: "Operaciones",
    items: [
      { href: "/flows", label: "Flujos", icon: GitBranch, permiso: null },
      { href: "/tasks", label: "Programacion", icon: Calendar, permiso: null },
      { href: "/logs", label: "Ejecuciones", icon: Activity, permiso: "ejecuciones.ver" },
      { href: "/resources", label: "Recursos", icon: Database, permiso: "recursos.ver" },
    ],
  },

  {
    section: "ADMINISTRACION",
    items: [
      { href: "/admin/general", label: "General", icon: Mail, permiso: "admin.settings" },
      { href: "/usuarios", label: "Usuarios", icon: Users, permiso: "sistema.usuarios" },
      { href: "/perfiles", label: "Perfiles", icon: Settings, permiso: "sistema.perfiles" },
      { href: "/groups", label: "Grupos", icon: Users, permiso: null },
    ],
  },
]

function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { data: session, status } = useSession()
  const { currentUserId, setCurrentUser } = useStore()
  const canLoadProtectedData = pathname !== "/login" && status === "authenticated"
  const { data: asignaciones = [] } = useAsignaciones({ enabled: canLoadProtectedData })
  const { data: perfiles = [] } = usePerfiles({ enabled: canLoadProtectedData })

  const sessionUser = session?.user
  const userId = sessionUser?.id ?? null
  const sessionLoading = status === "loading"

  React.useEffect(() => {
    setCurrentUser(userId)
  }, [userId, setCurrentUser])

  if (pathname === "/login") {
    return <>{children}</>
  }

  return (
    <div className="grid min-h-dvh grid-cols-[270px_1fr] max-lg:grid-cols-1">
      <aside className="flex flex-col gap-4 border-r border-sidebar-border bg-sidebar px-4 py-5 text-sidebar-foreground max-lg:max-h-60 max-lg:overflow-auto max-lg:border-b max-lg:border-r-0">
        <Link href="/" className="flex items-center gap-3 no-underline">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#5ba66f] to-[#d0b96f] font-black text-[#102219]">
            C
          </div>
          <div className="min-w-0">
            <h1 className="m-0 text-lg font-bold">Centinela</h1>
            <span className="text-xs text-sidebar-foreground/70">Sistema de gestion</span>
          </div>
        </Link>

        {sessionUser ? (
          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#5ba66f] to-[#d0b96f] font-black text-[#102219]">
                {sessionUser.name?.charAt(0).toUpperCase() ?? "?"}
              </span>
              <div className="grid min-w-0 gap-0">
                <strong className="truncate text-sm">{sessionUser.name ?? "Usuario"}</strong>
                <small className="truncate text-xs text-sidebar-foreground/60">{sessionUser.email}</small>
              </div>
            </div>
            <Button
              size="xs"
              variant="ghost"
              className="w-full text-sidebar-foreground/70 hover:bg-white/10 hover:text-white"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              Cerrar sesion
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center gap-2.5">
              <div className="size-9 shrink-0 rounded-full bg-white/10" />
              <div className="grid min-w-0 gap-1">
                <div className="h-3.5 w-24 rounded bg-white/10" />
                <div className="h-3 w-32 rounded bg-white/10" />
              </div>
            </div>
            <div className="h-6 w-full rounded-lg bg-white/10" />
          </div>
        )}

        <nav className="grid gap-4">
          {navSections.map((section) => (
            <div key={section.section} className="grid gap-1">
              <span className="px-2.5 text-[11px] font-bold uppercase tracking-widest text-sidebar-foreground/50">
                {section.section}
              </span>
              {section.items.map((item) => {
                const Icon = item.icon
                const permiso = item.permiso
                const hasPermiso = sessionLoading
                  ? true
                  : permiso
                    ? tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", permiso)
                    : currentUserId !== null

                if (!hasPermiso) return null

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border-0 px-3 py-2.5 text-left text-sm font-bold text-sidebar-foreground/90 no-underline transition-colors duration-150 hover:bg-white/10 hover:text-white",
                      (pathname === item.href || pathname.startsWith(`${item.href}/`)) && "bg-white/10 text-white"
                    )}
                  >
                    <Icon className="size-4" />
                    {item.label}
                  </Link>
                )
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="mb-1 text-xs text-sidebar-foreground/70">Centinela v1.0.0</p>
          <strong className="text-xs font-semibold">
            Sistema de gestion de flujos automatizados.
          </strong>
        </div>
      </aside>

      <main className="overflow-auto p-5 max-sm:p-3">{children}</main>
    </div>
  )
}

export { AppShell }
