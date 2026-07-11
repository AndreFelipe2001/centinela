import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import type {
  Asignacion,
  EmailConfig,
  Flujo,
  FlujoVersion,
  Grupo,
  Log,
  Perfil,
  Resource,
  ScrapingRun,
  ScrapingArtifact,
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
import type { PaginatedResponse } from "@/lib/pagination"
import { buildQueryString } from "@/lib/pagination"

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

const ALL_PAGE_SIZE = 10000

// --- Groups ---
export const groupKeys = { all: ["groups"] as const }

export function useGroups() {
  return useQuery<Grupo[]>({ queryKey: groupKeys.all, queryFn: () => listGroupsAction() as Promise<Grupo[]> })
}

export function useGroupsPaginated(page: number, pageSize: number, search: string) {
  return useQuery<PaginatedResponse<Grupo>>({
    queryKey: [...groupKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => listGroupsAction({ page, pageSize, search }) as Promise<PaginatedResponse<Grupo>>,
  })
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
  return useQuery<Flujo[]>({ queryKey: flowKeys.all, queryFn: () => listFlowsAction() as Promise<Flujo[]> })
}

export function useFlowsPaginated(page: number, pageSize: number, search: string) {
  return useQuery<PaginatedResponse<Flujo>>({
    queryKey: [...flowKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => listFlowsAction({ page, pageSize, search }) as Promise<PaginatedResponse<Flujo>>,
  })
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
      status?: string
      description?: string
      defaultRunProfile?: string
      defaultConcurrency?: number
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
      defaultRunProfile?: string
      defaultConcurrency?: number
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
  return useQuery<Tarea[]>({
    queryKey: taskKeys.all,
    queryFn: async () => {
      const res = await api<PaginatedResponse<Tarea>>(`/api/tasks?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
  })
}

export function useTasksPaginated(page: number, pageSize: number, search: string) {
  return useQuery<PaginatedResponse<Tarea>>({
    queryKey: [...taskKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => api(`/api/tasks?${buildQueryString({ page, pageSize, search })}`),
  })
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
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ flowId }: { flowId: string }) =>
      api<{ runId: string; status: string; resolvedMode: "graph" | "flat" }>(`/api/scraping/flows/${flowId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: runKeys.all })
    },
  })
}

export function useDebugFlowRun() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ flowId }: { flowId: string }) =>
      api<{ runId: string; status: string; resolvedMode: "graph" }>(`/api/scraping/flows/${flowId}/debug`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: runKeys.all })
    },
  })
}

export const runKeys = {
  all: ["runs"] as const,
  detail: (id: string) => ["runs", id] as const,
  byFlow: (flowId: string) => ["runs", "flow", flowId] as const,
}

export function useRuns() {
  return useQuery<ScrapingRun[]>({
    queryKey: runKeys.all,
    queryFn: () => api("/api/runs"),
    refetchInterval: 3_000,
  })
}

export function useRun(id: string, flowId: string, options?: QueryHookOptions) {
  return useQuery<ScrapingRun & { flowName: string | null; artifacts: ScrapingArtifact[] }>({
    queryKey: runKeys.detail(id),
    queryFn: () => api(`/api/flows/${flowId}/runs/${id}`),
    enabled: (options?.enabled ?? true) && Boolean(id),
    refetchInterval: 3_000,
  })
}

export function useRetryRunEmail(flowId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ runId, eventId }: { runId: string; eventId: string }) =>
      api<{ runId: string; eventId: string; attempts: number; status: "succeeded" }>(
        `/api/flows/${flowId}/runs/${runId}/emails/${eventId}/retry`,
        {
          method: "POST",
        }
      ),
    onSuccess: async (_data, variables) => {
      await qc.invalidateQueries({ queryKey: runKeys.detail(variables.runId) })
      await qc.invalidateQueries({ queryKey: runKeys.all })
    },
  })
}

export function useFlowRuns(flowId: string) {
  return useQuery<ScrapingRun[]>({
    queryKey: runKeys.byFlow(flowId),
    queryFn: () => api(`/api/flows/${flowId}/runs`),
    enabled: Boolean(flowId),
    refetchInterval: 3_000,
  })
}

export function useDeleteRun() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ flowId, runId }: { flowId: string; runId: string }) =>
      api(`/api/flows/${flowId}/runs/${runId}`, { method: "DELETE" }),
    onSuccess: async (_data, { flowId }) => {
      await qc.invalidateQueries({ queryKey: runKeys.byFlow(flowId) })
      await qc.invalidateQueries({ queryKey: runKeys.all })
    },
  })
}

export function useBulkDeleteRuns() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ flowId, ids }: { flowId: string; ids: string[] }) =>
      api(`/api/flows/${flowId}/runs`, {
        method: "DELETE",
        body: JSON.stringify({ ids }),
      }),
    onSuccess: async (_data, { flowId }) => {
      await qc.invalidateQueries({ queryKey: runKeys.byFlow(flowId) })
      await qc.invalidateQueries({ queryKey: runKeys.all })
    },
  })
}

export const logKeys = { all: ["logs"] as const }

export function useLogs(options?: QueryHookOptions) {
  return useQuery<Log[]>({
    queryKey: logKeys.all,
    queryFn: async () => {
      const res = await api<PaginatedResponse<Log>>(`/api/logs?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
    enabled: options?.enabled ?? true,
  })
}

export function useLogsPaginated(page: number, pageSize: number, search: string, options?: QueryHookOptions) {
  return useQuery<PaginatedResponse<Log>>({
    queryKey: [...logKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => api(`/api/logs?${buildQueryString({ page, pageSize, search })}`),
    enabled: options?.enabled ?? true,
  })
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

export function useUsuarios(options?: QueryHookOptions) {
  return useQuery<Usuario[]>({
    queryKey: usuarioKeys.all,
    queryFn: async () => {
      const res = await api<PaginatedResponse<Usuario>>(`/api/usuarios?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
    enabled: options?.enabled ?? true,
  })
}

export function useUsuariosPaginated(page: number, pageSize: number, search: string, options?: QueryHookOptions) {
  return useQuery<PaginatedResponse<Usuario>>({
    queryKey: [...usuarioKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => api(`/api/usuarios?${buildQueryString({ page, pageSize, search })}`),
    enabled: options?.enabled ?? true,
  })
}

export function useCreateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: {
      nombre: string
      email: string
      password: string
      isAdmin?: boolean
      asignaciones?: { grupoId: string; perfilId: string }[]
    }) =>
      api<Usuario>("/api/usuarios", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: usuarioKeys.all }),
        qc.invalidateQueries({ queryKey: asignacionKeys.all }),
      ])
    },
  })
}

export function useUpdateUsuario() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: {
      id: string
      nombre: string
      email: string
      password?: string
      isAdmin?: boolean
      asignaciones?: { grupoId: string; perfilId: string }[]
    }) =>
      api<Usuario>(`/api/usuarios/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: usuarioKeys.all }),
        qc.invalidateQueries({ queryKey: asignacionKeys.all }),
      ])
    },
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
    queryFn: async () => {
      const res = await api<PaginatedResponse<Perfil>>(`/api/perfiles?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
    enabled: options?.enabled ?? true,
  })
}

export function usePerfilesPaginated(page: number, pageSize: number, search: string) {
  return useQuery<PaginatedResponse<Perfil>>({
    queryKey: [...perfilKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => api(`/api/perfiles?${buildQueryString({ page, pageSize, search })}`),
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
    queryFn: async () => {
      const res = await api<PaginatedResponse<Asignacion>>(`/api/asignaciones?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
    enabled: options?.enabled ?? true,
  })
}

export function useAsignacionesPaginated(page: number, pageSize: number) {
  return useQuery<PaginatedResponse<Asignacion>>({
    queryKey: [...asignacionKeys.all, "paginated", { page, pageSize }],
    queryFn: () => api(`/api/asignaciones?${buildQueryString({ page, pageSize })}`),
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

// --- Resources ---
export const resourceKeys = { all: ["resources"] as const, detail: (id: string) => ["resources", id] as const }

export function useResources() {
  return useQuery<Resource[]>({
    queryKey: resourceKeys.all,
    queryFn: async () => {
      const res = await api<PaginatedResponse<Resource>>(`/api/resources?${buildQueryString({ page: 1, pageSize: ALL_PAGE_SIZE })}`)
      return res.data
    },
  })
}

export function useResourcesPaginated(page: number, pageSize: number, search: string) {
  return useQuery<PaginatedResponse<Resource>>({
    queryKey: [...resourceKeys.all, "paginated", { page, pageSize, search }],
    queryFn: () => api(`/api/resources?${buildQueryString({ page, pageSize, search })}`),
  })
}

export function useResource(id: string) {
  return useQuery<Resource>({
    queryKey: resourceKeys.detail(id),
    queryFn: () => api(`/api/resources/${id}`),
    enabled: Boolean(id),
  })
}

export function useCreateResource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: { name: string; description?: string; type: string; templateUrl?: string; param?: string; values?: string[]; groupIds?: string[] }) =>
      api<Resource>("/api/resources", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: resourceKeys.all }),
  })
}

export function useUpdateResource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; description?: string; type?: string; templateUrl?: string; param?: string; values?: string[]; groupIds?: string[] }) =>
      api<Resource>(`/api/resources/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: resourceKeys.all }),
  })
}

export function useDeleteResource() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api(`/api/resources/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: resourceKeys.all }),
  })
}

// --- Admin / System Settings ---
export const settingKeys = { all: ["settings"] as const }

export function useSystemSettings() {
  return useQuery<EmailConfig>({
    queryKey: settingKeys.all,
    queryFn: () => api("/api/admin/settings"),
  })
}

export function useUpdateSystemSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: EmailConfig) =>
      api("/api/admin/settings", { method: "PUT", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: settingKeys.all }),
  })
}

// --- Seed ---
export function useSeed() {
  return useMutation({
    mutationFn: () => api<{ success: boolean; adminId: string }>("/api/seed", { method: "POST" }),
  })
}
