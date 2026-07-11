"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import {
  Activity,
  Database,
  GitBranch,
  LayoutDashboard,
  Mail,
  Settings,
  Users,
} from "lucide-react"
import { useAsignaciones, usePerfiles } from "@/hooks/queries"
import { normalizeRedirectTarget } from "@/lib/app-url"
import { tienePermisoGlobal } from "@/lib/permissions"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface NavItem {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  permiso: string | null
  adminOnly?: boolean
}

const navSections: { section: string; items: NavItem[] }[] = [
  {
    section: "General",
    items: [{ href: "/", label: "Panel general", icon: LayoutDashboard, permiso: null }],
  },
  {
    section: "Operaciones",
    items: [
      { href: "/flows", label: "Flujos", icon: GitBranch, permiso: "flujos.ver" },
      { href: "/logs", label: "Historial", icon: Activity, permiso: null, adminOnly: true },
      { href: "/resources", label: "Recursos", icon: Database, permiso: "recursos.ver" },
    ],
  },

  {
    section: "ADMINISTRACION",
    items: [
      { href: "/admin/general", label: "General", icon: Mail, permiso: null, adminOnly: true },
      { href: "/usuarios", label: "Usuarios", icon: Users, permiso: null, adminOnly: true },
      { href: "/perfiles", label: "Perfiles", icon: Settings, permiso: null, adminOnly: true },
      { href: "/groups", label: "Grupos", icon: Users, permiso: null, adminOnly: true },
    ],
  },
]

function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session, status } = useSession()
  const { currentUserId, currentUserIsAdmin, setCurrentUser } = useStore()
  const canLoadProtectedData = pathname !== "/login" && status === "authenticated"
  const { data: asignaciones = [] } = useAsignaciones({ enabled: canLoadProtectedData })
  const { data: perfiles = [] } = usePerfiles({ enabled: canLoadProtectedData })

  const sessionUser = session?.user
  const userId = sessionUser?.id ?? null
  const sessionLoading = status === "loading"

  React.useEffect(() => {
    setCurrentUser(userId, Boolean(sessionUser?.isAdmin))
  }, [userId, sessionUser?.isAdmin, setCurrentUser])

  async function handleSignOut() {
    const result = await signOut({
      redirect: false,
      callbackUrl: "/login",
    })

    router.replace(normalizeRedirectTarget(result?.url, "/login"))
    router.refresh()
  }

  if (pathname === "/login") {
    return <>{children}</>
  }

  return (
    <div className="h-dvh grid grid-rows-[auto_1fr] overflow-hidden">
      <header className="flex items-center justify-between border-b border-sidebar-border bg-sidebar px-4 py-2 text-sidebar-foreground">
        <Link href="/" className="flex items-center gap-2 no-underline">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#5ba66f] to-[#d0b96f] font-black text-[#102219] text-sm">
            C
          </div>
          <span className="text-sm font-bold">Centinela</span>
        </Link>

        <div className="flex items-center gap-4">
          {sessionUser ? (
            <>
              <div className="flex items-center gap-2 text-sm">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#5ba66f] to-[#d0b96f] font-black text-[#102219] text-xs">
                  {sessionUser.name?.charAt(0).toUpperCase() ?? "?"}
                </span>
                <div className="hidden min-w-0 sm:block">
                  <strong className="truncate text-sm">{sessionUser.name ?? "Usuario"}</strong>
                  <span className="ml-2 text-xs text-sidebar-foreground/60">{sessionUser.email}</span>
                </div>
              </div>
              <Button
                size="xs"
                variant="ghost"
                className="text-sidebar-foreground/70 hover:bg-white/10 hover:text-white"
                onClick={handleSignOut}
              >
                Cerrar sesion
              </Button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div className="size-7 rounded-full bg-white/10" />
              <div className="h-3.5 w-24 rounded bg-white/10" />
            </div>
          )}
        </div>
      </header>

      <div className="grid grid-cols-[220px_1fr] max-lg:grid-cols-1 overflow-hidden">
        <aside className="flex flex-col gap-3 border-r border-sidebar-border bg-sidebar px-3 py-3 text-sidebar-foreground overflow-y-auto max-lg:max-h-48 max-lg:border-b max-lg:border-r-0">
          <nav className="grid gap-3">
            {navSections.map((section) => (
              <div key={section.section} className="grid gap-0.5">
                <span className="px-2 text-[10px] font-bold uppercase tracking-widest text-sidebar-foreground/50">
                  {section.section}
                </span>
                {section.items.map((item) => {
                  const Icon = item.icon
                  const permiso = item.permiso
                  const isAdminOnly = item.adminOnly ?? false
                  const hasPermiso = sessionLoading
                    ? true
                    : isAdminOnly
                      ? currentUserIsAdmin
                      : permiso
                        ? tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", permiso, currentUserIsAdmin)
                        : currentUserId !== null

                  if (!hasPermiso) return null

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border-0 px-2.5 py-2 text-left text-sm font-semibold text-sidebar-foreground/90 no-underline transition-colors duration-150 hover:bg-white/10 hover:text-white",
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

          <div className="mt-auto border-t border-white/10 pt-3 text-xs text-sidebar-foreground/50">
            by AFPH &copy; {new Date().getFullYear()}
          </div>
        </aside>

        <main className="overflow-auto p-5 max-sm:p-3">{children}</main>
      </div>
    </div>
  )
}

export { AppShell }
