"use client"

import { createContext, useContext, useState, type ReactNode } from "react"

export { ALL_PERMISOS, type Permiso } from "@/lib/system-defaults"

export type Grupo = { id: string; name: string; description: string }
export type Flujo = {
  id: string; name: string; groupId: string
  status: string; description: string
  defaultRunProfile: string; defaultConcurrency: number
  config: Record<string, unknown> | null; createdAt: string
}
export type ScrapingRun = {
  id: string
  jobId: string
  flowId: string | null
  executionKind: "real" | "debug"
  requestedMode: "auto" | "graph" | "flat"
  resolvedMode: "graph" | "flat"
  browserMode: "headless" | "headful"
  status: "pending" | "running" | "succeeded" | "failed" | "cancelled"
  triggerReason: string
  assignedWorker: string | null
  attemptCount: number
  errorMessage: string | null
  extractionResult: Record<string, unknown> | null
  inputPayload: Record<string, unknown>
  data: Record<string, unknown> | null
  startedAt: string | null
  finishedAt: string | null
  createdAt: string
  updatedAt: string
}
export type ScrapingArtifact = {
  id: string
  runId: string | null
  kind: string
  contentType: string
  content: string
  data: Record<string, unknown>
  createdAt: string
}
export type FlujoVersion = {
  id: string
  flowId: string
  versionNumber: number
  config: Record<string, unknown>
  createdAt: string
  createdByUserName: string | null
}
export type Tarea = {
  id: string
  flowId: string
  frequency: string
  time: string
  status: string
  notes: string
  nextRunAt?: string | null
  lastRunAt?: string | null
}
export type Log = { id: string; flowId: string; flowName: string; mode: string; result: string; message: string; date: string }
export type Usuario = { id: string; nombre: string; email: string; isAdmin: boolean }
export type Perfil = { id: string; nombre: string; permisos: string[] }
export type Asignacion = { id: string; usuarioId: string; grupoId: string; perfilId: string }
export type SystemSetting = { id: string; key: string; value: string }
export type Resource = {
  id: string
  name: string
  description: string
  type: string
  templateUrl: string | null
  param: string | null
  values: string[]
  groupIds: string[]
  createdAt: string
}
export type EmailConfig = {
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpPass: string
  fromEmail: string
  fromName: string
  secure: boolean
}
type StoreContextType = {
  currentUserId: string | null
  currentUserIsAdmin: boolean
  setCurrentUser: (id: string | null, isAdmin?: boolean) => void
}

const StoreContext = createContext<StoreContextType | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentUserIsAdmin, setCurrentUserIsAdmin] = useState(false)

  function setCurrentUser(id: string | null, isAdmin = false) {
    setCurrentUserId(id)
    setCurrentUserIsAdmin(Boolean(id) && isAdmin)
  }

  return (
    <StoreContext.Provider value={{ currentUserId, currentUserIsAdmin, setCurrentUser }}>
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error("useStore must be used within StoreProvider")
  return ctx
}
