"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Ellipsis } from "lucide-react"
import { startTransition, useCallback, useMemo, useState } from "react"
import { toast } from "sonner"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { FlowDebugDialog } from "@/components/flows/flow-debug-dialog"
import { FlowRunDialog } from "@/components/flows/flow-run-dialog"
import { FlowTaskScheduler } from "@/components/tasks/flow-task-scheduler"
import { BadgeStatus } from "@/components/badge-status"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { PaginationBar } from "@/components/pagination-bar"
import { SearchInput } from "@/components/search-input"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  useAsignaciones,
  useCreateFlow,
  useDeleteFlow,
  useFlows,
  useGroups,
  usePerfiles,
  useUpdateFlow,
} from "@/hooks/queries"
import { groupName, gruposConPermiso, puedeCrearFlujo, tienePermisoEnGrupo, tienePermisoGlobal } from "@/lib/permissions"
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination"
import type { Flujo } from "@/lib/store"
import { useStore } from "@/lib/store"

export function FlowsView() {
  const router = useRouter()
  const { currentUserId } = useStore()
  const { data: groups = [] } = useGroups()
  const { data: flows = [] } = useFlows()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const createFlow = useCreateFlow()
  const updateFlow = useUpdateFlow()
  const deleteFlow = useDeleteFlow()
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [schedulerOpen, setSchedulerOpen] = useState(false)
  const [runDialogOpen, setRunDialogOpen] = useState(false)
  const [debugDialogOpen, setDebugDialogOpen] = useState(false)
  const [flowToDelete, setFlowToDelete] = useState<Flujo | null>(null)
  const [editingFlow, setEditingFlow] = useState<Flujo | null>(null)
  const [schedulerFlow, setSchedulerFlow] = useState<Flujo | null>(null)
  const [runFlow, setRunFlow] = useState<Flujo | null>(null)
  const [debugFlow, setDebugFlow] = useState<Flujo | null>(null)
  const [search, setSearch] = useState("")
  const [groupFilter, setGroupFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [flowName, setFlowName] = useState("")
  const [flowGroup, setFlowGroup] = useState("")
  const [flowType, setFlowType] = useState("ETL")
  const [flowStatus, setFlowStatus] = useState("Activo")
  const [flowDescription, setFlowDescription] = useState("")
  const [flowRunProfile, setFlowRunProfile] = useState("balanced")
  const [flowConcurrency, setFlowConcurrency] = useState("1")

  const grupoIdsVer = gruposConPermiso(groups, asignaciones, perfiles, currentUserId ?? "", "flujos.ver").map((group) => group.id)
  const grupoIdsCrear = gruposConPermiso(groups, asignaciones, perfiles, currentUserId ?? "", "flujos.crear")
  const editableGroupIds = new Set(grupoIdsCrear.map((group) => group.id))

  const filteredFlows = useMemo(() => {
    return flows.filter((flow) => {
      if (!grupoIdsVer.includes(flow.groupId)) return false
      const haystack = `${flow.name} ${groupName(groups, flow.groupId)} ${flow.status} ${flow.type}`.toLowerCase()
      return haystack.includes(search.toLowerCase()) && (groupFilter === "all" || flow.groupId === groupFilter)
    })
  }, [flows, grupoIdsVer, search, groupFilter, groups])

  const total = filteredFlows.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedFlows = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return filteredFlows.slice(start, start + pageSize)
  }, [filteredFlows, safePage, pageSize])

  const openCreate = useCallback(() => {
    setEditingFlow(null)
    setFlowName("")
    setFlowGroup(grupoIdsCrear[0]?.id ?? "")
    setFlowType("ETL")
    setFlowStatus("Activo")
    setFlowDescription("")
    setFlowRunProfile("balanced")
    setFlowConcurrency("1")
    setCreateModalOpen(true)
  }, [grupoIdsCrear])

  const openEdit = useCallback((flow: Flujo) => {
    setEditingFlow(flow)
    setFlowName(flow.name)
    setFlowGroup(flow.groupId)
    setFlowType(flow.type)
    setFlowStatus(flow.status)
    setFlowDescription(flow.description)
    setFlowRunProfile(flow.defaultRunProfile)
    setFlowConcurrency(String(flow.defaultConcurrency))
    setEditModalOpen(true)
  }, [])

  const saveFlow = useCallback(async () => {
    if (!flowName.trim() || !flowGroup) return
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flowGroup, "flujos.crear")) return

    try {
      const flow = await createFlow.mutateAsync({
        name: flowName.trim(),
        groupId: flowGroup,
        type: flowType,
        status: flowStatus,
        description: flowDescription.trim(),
        defaultRunProfile: flowRunProfile,
        defaultConcurrency: Number(flowConcurrency) || 1,
      })

      toast.success("Flujo creado", {
        description: "Ahora puedes editar su configuracion JSON.",
      })
      setCreateModalOpen(false)
      startTransition(() => {
        router.push(`/flows/${flow.id}`)
      })
    } catch (error) {
      toast.error("No fue posible crear el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [flowName, flowGroup, flowType, flowStatus, flowDescription, flowRunProfile, flowConcurrency, currentUserId, asignaciones, perfiles, createFlow, router])

  const saveEditedFlow = useCallback(async () => {
    if (!editingFlow || !flowName.trim() || !flowGroup) return
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", editingFlow.groupId, "flujos.editar")) return

    try {
      await updateFlow.mutateAsync({
        id: editingFlow.id,
        name: flowName.trim(),
        groupId: flowGroup,
        type: flowType,
        status: flowStatus,
        description: flowDescription.trim(),
        defaultRunProfile: flowRunProfile,
        defaultConcurrency: Number(flowConcurrency) || 1,
      })

      toast.success("Flujo actualizado", {
        description: "La informacion general del flujo se guardo correctamente.",
      })
      setEditModalOpen(false)
      setEditingFlow(null)
    } catch (error) {
      toast.error("No fue posible actualizar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [editingFlow, flowName, flowGroup, flowType, flowStatus, flowDescription, flowRunProfile, flowConcurrency, asignaciones, perfiles, currentUserId, updateFlow])

  const duplicateFlow = useCallback(async (flow: Flujo) => {
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.crear")) return

    try {
      const duplicated = await createFlow.mutateAsync({
        name: `${flow.name} copia`,
        groupId: flow.groupId,
        type: flow.type,
        status: "Borrador",
        description: flow.description,
        defaultRunProfile: flow.defaultRunProfile,
        defaultConcurrency: flow.defaultConcurrency,
        config: flow.config,
      })

      toast.success("Flujo duplicado", {
        description: `Se creo "${duplicated.name}" con la configuracion del flujo original.`,
      })
    } catch (error) {
      toast.error("No fue posible duplicar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [asignaciones, perfiles, currentUserId, createFlow])

  const openTaskScheduler = useCallback((flow: Flujo) => {
    setSchedulerFlow(flow)
    setSchedulerOpen(true)
  }, [])

  const openRunDialog = useCallback((flow: Flujo) => {
    setRunFlow(flow)
    setRunDialogOpen(true)
  }, [])

  const openDebugDialog = useCallback((flow: Flujo) => {
    setDebugFlow(flow)
    setDebugDialogOpen(true)
  }, [])

  const deleteFlowAction = useCallback(async () => {
    if (!flowToDelete) return
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flowToDelete.groupId, "flujos.eliminar")) return

    try {
      await deleteFlow.mutateAsync(flowToDelete.id)
      toast.success("Flujo eliminado", {
        description: "El flujo y sus tareas asociadas fueron eliminados.",
      })
      setFlowToDelete(null)
    } catch (error) {
      toast.error("No fue posible eliminar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [flowToDelete, currentUserId, asignaciones, perfiles, deleteFlow])

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  return (<>

      <SectionHeader
        title="Flujos"
        description="Automatizaciones organizadas por grupos."
        action={puedeCrearFlujo(groups, asignaciones, perfiles, currentUserId) && <Button size="sm" onClick={openCreate}>Nuevo flujo</Button>}
      />

      <div className="mb-3 grid grid-cols-[1fr_240px] gap-2.5 max-sm:grid-cols-1">
        <SearchInput value={search} onChange={handleSearch} placeholder="Buscar por nombre, grupo o estado..." />
        <NativeSelect value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}>
          <option value="all">Todos los grupos</option>
          {groups.filter((group) => grupoIdsVer.includes(group.id)).map((group) => (
            <option key={group.id} value={group.id}>{group.name}</option>
          ))}
        </NativeSelect>
      </div>

      <DataTable
        columns={[
          {
            key: "name",
            header: "Flujo",
            cell: (flow: Flujo) => (
              <div>
                <span className="block font-extrabold text-foreground">{flow.name}</span>
                <span className="block text-xs text-muted-foreground">{flow.description || "Sin descripcion"}</span>
              </div>
            ),
          },
          {
            key: "group",
            header: "Grupo",
            cell: (flow: Flujo) => groupName(groups, flow.groupId),
          },
          {
            key: "type",
            header: "Tipo",
            cell: (flow: Flujo) => flow.type,
          },
          {
            key: "status",
            header: "Estado",
            cell: (flow: Flujo) => (
              <BadgeStatus variant={flow.status === "Activo" ? "green" : flow.status === "Pausado" ? "orange" : "gray"}>
                {flow.status}
              </BadgeStatus>
            ),
          },
          {
            key: "steps",
            header: "Pasos",
            cell: (flow: Flujo) => (flow.config?.steps as unknown[])?.length ?? 0,
          },
          {
            key: "runtime",
            header: "Runtime",
            cell: (flow: Flujo) => `${flow.defaultRunProfile} / ${flow.defaultConcurrency}`,
          },
          {
            key: "actions",
            header: "Acciones",
            className: "w-1",
            cell: (flow: Flujo) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon-xs" aria-label={`Acciones para ${flow.name}`}>
                    <Ellipsis className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-48">
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.editar") && (
                    <DropdownMenuItem asChild>
                      <Link href={`/flows/${flow.id}`}>Configurar JSON</Link>
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.editar") && (
                    <DropdownMenuItem onClick={() => openEdit(flow)}>
                      Editar informacion
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar") && (
                    <DropdownMenuItem onClick={() => openRunDialog(flow)}>
                      Ejecutar flujo real
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar") && (
                    <DropdownMenuItem onClick={() => openDebugDialog(flow)}>
                      Depurar flujo
                    </DropdownMenuItem>
                  )}
                  {tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.ver") && (
                    <DropdownMenuItem asChild>
                      <Link href={`/flows/${flow.id}/runs`}>Ver runs</Link>
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.crear") && (
                    <DropdownMenuItem onClick={() => duplicateFlow(flow)}>
                      Duplicar flujo
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "tareas.crear") && (
                    <DropdownMenuItem onClick={() => openTaskScheduler(flow)}>
                      Programar tarea
                    </DropdownMenuItem>
                  )}
                  {tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.eliminar") && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setFlowToDelete(flow)}>
                        Eliminar
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]}
        data={paginatedFlows}
        emptyMessage="No hay flujos registrados."
        minWidth="620px"
      />

      <PaginationBar
        page={safePage}
        totalPages={totalPages}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
      />

      <ModalWrapper open={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Crear flujo" size="default">
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <label className="grid gap-1.5 font-bold text-foreground">
              Nombre
              <Input value={flowName} onChange={(event) => setFlowName(event.target.value)} placeholder="Ej: Sincronizar usuarios" />
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Grupo
              <NativeSelect value={flowGroup} onChange={(event) => setFlowGroup(event.target.value)}>
                {grupoIdsCrear.map((group) => (
                  <option key={group.id} value={group.id}>{group.name}</option>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Tipo
              <NativeSelect value={flowType} onChange={(event) => setFlowType(event.target.value)}>
                <option>ETL</option>
                <option>Integracion API</option>
                <option>Validacion</option>
                <option>Notificacion</option>
                <option>Proceso batch</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Estado
              <NativeSelect value={flowStatus} onChange={(event) => setFlowStatus(event.target.value)}>
                <option>Activo</option>
                <option>Borrador</option>
                <option>Pausado</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Perfil por defecto
              <NativeSelect value={flowRunProfile} onChange={(event) => setFlowRunProfile(event.target.value)}>
                <option value="safe">safe</option>
                <option value="balanced">balanced</option>
                <option value="aggressive">aggressive</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Concurrencia por defecto
              <Input type="number" min={1} value={flowConcurrency} onChange={(event) => setFlowConcurrency(event.target.value)} />
            </label>
          </div>
          <label className="grid gap-1.5 font-bold text-foreground">
            Descripcion
            <Textarea value={flowDescription} onChange={(event) => setFlowDescription(event.target.value)} placeholder="Objetivo del flujo" />
          </label>
          <Button className="w-full" onClick={saveFlow} disabled={createFlow.isPending}>
            {createFlow.isPending ? "Creando..." : "Crear y configurar"}
          </Button>
        </div>
      </ModalWrapper>

      <ModalWrapper open={editModalOpen} onClose={() => setEditModalOpen(false)} title="Editar flujo" size="default">
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <label className="grid gap-1.5 font-bold text-foreground">
              Nombre
              <Input value={flowName} onChange={(event) => setFlowName(event.target.value)} placeholder="Ej: Sincronizar usuarios" />
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Grupo
              <NativeSelect value={flowGroup} onChange={(event) => setFlowGroup(event.target.value)}>
                {groups
                  .filter((group) => editableGroupIds.has(group.id) || group.id === editingFlow?.groupId)
                  .map((group) => (
                    <option key={group.id} value={group.id}>{group.name}</option>
                  ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Tipo
              <NativeSelect value={flowType} onChange={(event) => setFlowType(event.target.value)}>
                <option>ETL</option>
                <option>Integracion API</option>
                <option>Validacion</option>
                <option>Notificacion</option>
                <option>Proceso batch</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Estado
              <NativeSelect value={flowStatus} onChange={(event) => setFlowStatus(event.target.value)}>
                <option>Activo</option>
                <option>Borrador</option>
                <option>Pausado</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Perfil por defecto
              <NativeSelect value={flowRunProfile} onChange={(event) => setFlowRunProfile(event.target.value)}>
                <option value="safe">safe</option>
                <option value="balanced">balanced</option>
                <option value="aggressive">aggressive</option>
              </NativeSelect>
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Concurrencia por defecto
              <Input type="number" min={1} value={flowConcurrency} onChange={(event) => setFlowConcurrency(event.target.value)} />
            </label>
          </div>
          <label className="grid gap-1.5 font-bold text-foreground">
            Descripcion
            <Textarea value={flowDescription} onChange={(event) => setFlowDescription(event.target.value)} placeholder="Objetivo del flujo" />
          </label>
          <Button className="w-full" onClick={saveEditedFlow} disabled={updateFlow.isPending}>
            {updateFlow.isPending ? "Guardando..." : "Guardar cambios"}
          </Button>
        </div>
      </ModalWrapper>

      <ConfirmActionDialog
        open={flowToDelete !== null}
        title="Eliminar flujo"
        description={
          flowToDelete
            ? `Se eliminara el flujo "${flowToDelete.name}" y sus tareas asociadas. Esta accion no se puede deshacer.`
            : "Esta accion no se puede deshacer."
        }
        confirmLabel="Eliminar"
        onOpenChange={(open) => {
          if (!open) {
            setFlowToDelete(null)
          }
        }}
        onConfirm={deleteFlowAction}
      />

      <FlowTaskScheduler
        flow={schedulerFlow}
        open={schedulerOpen}
        onOpenChange={(open) => {
          setSchedulerOpen(open)
          if (!open) {
            setSchedulerFlow(null)
          }
        }}
        canCreate={schedulerFlow ? tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", schedulerFlow.groupId, "tareas.crear") : false}
        canEdit={schedulerFlow ? tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", schedulerFlow.groupId, "tareas.editar") : false}
        canDelete={schedulerFlow ? tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", schedulerFlow.groupId, "tareas.eliminar") : false}
      />

      <FlowRunDialog
        flow={runFlow}
        open={runDialogOpen}
        onOpenChange={(open) => {
          setRunDialogOpen(open)
          if (!open) {
            setRunFlow(null)
          }
        }}
      />

      <FlowDebugDialog
        flow={debugFlow}
        open={debugDialogOpen}
        onOpenChange={(open) => {
          setDebugDialogOpen(open)
          if (!open) {
            setDebugFlow(null)
          }
        }}
      />
    
  </>)
}
