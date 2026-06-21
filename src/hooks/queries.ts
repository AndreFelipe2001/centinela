import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type {
  Asignacion,
  Flujo,
  FlujoVersion,
  Grupo,
  Log,
  Perfil,
  Tarea,
  Usuario,
} from "@/lib/store"
import {
  createGroupAction,
  deleteGroupAction,
  listGroupsAction,
  updateGroupAction,
} from "@/actions/group-actions"
import {
  createFlowAction,
  deleteFlowAction,
  getFlowAction,
  listFlowsAction,
  listFlowVersionsAction,
  restoreFlowVersionAction,
  updateFlowAction,
  updateFlowConfigAction,
} from "@/actions/flow-actions"

type QueryHookOptions = {
  enabled?: boolean
}

async function api<T = unknown>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  })
  if (res.status === 401 && typeof window !== "undefined") {
    if (window.location.pathname === "/login") {
      throw new Error("Unauthorized")
    }

    const callbackUrl = `${window.location.pathname}${window.location.search}`
    window.location.href =
      callbackUrl === "/"
        ? "/login"
        : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
    throw new Error("Unauthorized")
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Request failed" }))
    throw new Error(err.error ?? `HTTP ${res.status}`)
  }
  return res.json()
}

// --- Groups ---
export const groupKeys = { all: ["groups"] as const }

export function useGroups() {
  return useQuery<Grupo[]>({ queryKey: groupKeys.all, queryFn: () => listGroupsAction() })
}

export function useCreateGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; description?: string }) => createGroupAction(data),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: groupKeys.all }),
        qc.invalidateQueries({ queryKey: asignacionKeys.all }),
      ])
    },
  })
}

export function useUpdateGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; name: string; description?: string }) => updateGroupAction(id, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.all }),
  })
}

export function useDeleteGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteGroupAction(id),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: groupKeys.all }),
        qc.invalidateQueries({ queryKey: asignacionKeys.all }),
        qc.invalidateQueries({ queryKey: flowKeys.all }),
        qc.invalidateQueries({ queryKey: taskKeys.all }),
      ])
    },
  })
}

export const flowKeys = {
  all: ["flows"] as const,
  detail: (id: string) => ["flows", id] as const,
  versions: (id: string) => ["flows", id, "versions"] as const,
}

export function useFlows() {
  return useQuery<Flujo[]>({ queryKey: flowKeys.all, queryFn: () => listFlowsAction() })
}

export function useFlow(id: string) {
  return useQuery<Flujo>({
    queryKey: flowKeys.detail(id),
    queryFn: () => getFlowAction(id),
    enabled: Boolean(id),
  })
}

export function useFlowVersions(id: string) {
  return useQuery<FlujoVersion[]>({
    queryKey: flowKeys.versions(id),
    queryFn: () => listFlowVersionsAction(id),
    enabled: Boolean(id),
  })
}

export function useCreateFlow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      name: string
      groupId: string
      type: string
      status?: string
      description?: string
      config?: Record<string, unknown> | null
    }) => createFlowAction(data),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: flowKeys.all })
    },
  })
}

export function useUpdateFlow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: {
      id: string
      name?: string
      groupId?: string
      type?: string
      status?: string
      description?: string
      config?: Record<string, unknown> | null
    }) => updateFlowAction(id, data),
    onSuccess: async (flow) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: flowKeys.all }),
        qc.invalidateQueries({ queryKey: flowKeys.detail(flow.id) }),
      ])
    },
  })
}

export function useUpdateFlowConfig() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, config }: { id: string; config: Record<string, unknown> }) =>
      updateFlowConfigAction(id, config),
    onSuccess: async (flow) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: flowKeys.all }),
        qc.invalidateQueries({ queryKey: flowKeys.detail(flow.id) }),
        qc.invalidateQueries({ queryKey: flowKeys.versions(flow.id) }),
      ])
    },
  })
}

export function useRestoreFlowVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ flowId, versionId }: { flowId: string; versionId: string }) =>
      restoreFlowVersionAction(flowId, versionId),
    onSuccess: async (flow) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: flowKeys.all }),
        qc.invalidateQueries({ queryKey: flowKeys.detail(flow.id) }),
        qc.invalidateQueries({ queryKey: flowKeys.versions(flow.id) }),
      ])
    },
  })
}

export function useDeleteFlow() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteFlowAction(id),
    onSuccess: async (_, id) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: flowKeys.all }),
        qc.invalidateQueries({ queryKey: taskKeys.all }),
        qc.removeQueries({ queryKey: flowKeys.detail(id) }),
      ])
    },
  })
}

export const taskKeys = { all: ["tasks"] as const }

export function useTasks() {
  return useQuery<Tarea[]>({ queryKey: taskKeys.all, queryFn: () => api("/api/tasks") })
}

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api("/api/tasks", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.all }),
  })
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; frequency?: string; time?: string; status?: string; notes?: string }) =>
      api(`/api/tasks/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.all }),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/api/tasks/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: taskKeys.all }),
  })
}

export function useLaunchFlowRun() {
  return useMutation({
    mutationFn: ({ flowId, ...data }: { flowId: string; mode: "graph" | "flat"; concurrency?: number; profile?: string; outputPath?: string }) =>
      api(`/api/scraping/flows/${flowId}/run`, { method: "POST", body: JSON.stringify(data) }),
  })
}

export const logKeys = { all: ["logs"] as const }

export function useLogs() {
  return useQuery<Log[]>({ queryKey: logKeys.all, queryFn: () => api("/api/logs") })
}

export function useCreateLog() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api("/api/logs", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: logKeys.all }),
  })
}

export function useClearLogs() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api("/api/logs", { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: logKeys.all }),
  })
}

// --- Usuarios ---
export const usuarioKeys = { all: ["usuarios"] as const }

export function useUsuarios() {
  return useQuery<Usuario[]>({ queryKey: usuarioKeys.all, queryFn: () => api("/api/usuarios") })
}

export function useCreateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { nombre: string; email: string; password: string }) =>
      api<Usuario>("/api/usuarios", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: usuarioKeys.all }),
  })
}

export function useUpdateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; nombre: string; email: string; password?: string }) =>
      api<Usuario>(`/api/usuarios/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: usuarioKeys.all }),
  })
}

export function useDeleteUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/api/usuarios/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: usuarioKeys.all }); qc.invalidateQueries({ queryKey: asignacionKeys.all }) },
  })
}

// --- Perfiles ---
export const perfilKeys = { all: ["perfiles"] as const }

export function usePerfiles(options?: QueryHookOptions) {
  return useQuery<Perfil[]>({
    queryKey: perfilKeys.all,
    queryFn: () => api("/api/perfiles"),
    enabled: options?.enabled ?? true,
  })
}

export function useCreatePerfil() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { nombre: string; permisos: string[] }) => api<Perfil>("/api/perfiles", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: perfilKeys.all }),
  })
}

export function useUpdatePerfil() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; nombre: string; permisos: string[] }) =>
      api<Perfil>(`/api/perfiles/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: perfilKeys.all }),
  })
}

export function useDeletePerfil() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/api/perfiles/${id}`, { method: "DELETE" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: perfilKeys.all }); qc.invalidateQueries({ queryKey: asignacionKeys.all }) },
  })
}

export const asignacionKeys = { all: ["asignaciones"] as const }

export function useAsignaciones(options?: QueryHookOptions) {
  return useQuery<Asignacion[]>({
    queryKey: asignacionKeys.all,
    queryFn: () => api("/api/asignaciones"),
    enabled: options?.enabled ?? true,
  })
}

export function useCreateAsignacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { usuarioId: string; grupoId: string; perfilId: string }) =>
      api("/api/asignaciones", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: asignacionKeys.all }),
  })
}

export function useDeleteAsignacion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/api/asignaciones/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: asignacionKeys.all }),
  })
}

// --- Seed ---
export function useSeed() {
  return useMutation({
    mutationFn: () => api<{ success: boolean; adminId: string }>("/api/seed", { method: "POST" }),
  })
}
