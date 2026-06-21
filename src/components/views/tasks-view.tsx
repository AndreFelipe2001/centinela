"use client"

import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { BadgeStatus } from "@/components/badge-status"
import { DataTable } from "@/components/data-table"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { PaginationBar } from "@/components/pagination-bar"
import { Panel } from "@/components/panel"
import { SearchInput } from "@/components/search-input"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect } from "@/components/ui/native-select"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import {
  useAsignaciones,
  useCreateLog,
  useCreateTask,
  useFlows,
  useGroups,
  usePerfiles,
  useTasks,
} from "@/hooks/queries"
import { groupName, gruposConPermiso, puedeCrearTarea, tienePermisoEnGrupo } from "@/lib/permissions"
import { CRON_PRESETS, findCronPresetByCron, isValidCronExpression } from "@/lib/task-schedules"
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination"
import { useStore, type Tarea } from "@/lib/store"

export function TasksView() {
  const searchParams = useSearchParams()
  const { currentUserId } = useStore()
  const { data: flows = [] } = useFlows()
  const { data: tasks = [] } = useTasks()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const createTask = useCreateTask()
  const createLog = useCreateLog()
  const [modalOpen, setModalOpen] = useState(false)
  const [taskFlow, setTaskFlow] = useState("")
  const [taskPreset, setTaskPreset] = useState(CRON_PRESETS[0]?.id ?? "")
  const [taskCronExpression, setTaskCronExpression] = useState(CRON_PRESETS[0]?.cron ?? "")
  const [taskStatus, setTaskStatus] = useState("Activa")
  const [taskNotes, setTaskNotes] = useState("")
  const [search, setSearch] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const groups = useGroups()
  const { data: groupsData = [] } = groups

  const grupoIds = gruposConPermiso(groupsData, asignaciones, perfiles, currentUserId ?? "", "tareas.ver").map((group) => group.id)
  const tareaGrupoIds = gruposConPermiso(groupsData, asignaciones, perfiles, currentUserId ?? "", "tareas.crear")
  const requestedFlowId = searchParams.get("flowId")
  const shouldOpenCreate = searchParams.get("create") === "1"

  const visibleTasks = useMemo(() => {
    return tasks.filter((task) => {
      const flow = flows.find((item) => item.id === task.flowId)
      return flow && grupoIds.includes(flow.groupId)
    })
  }, [tasks, flows, grupoIds])

  const searchedTasks = useMemo(() => {
    if (!search.trim()) return visibleTasks
    const q = search.toLowerCase()
    return visibleTasks.filter((task) => {
      const flow = flows.find((f) => f.id === task.flowId)
      return (
        task.frequency.toLowerCase().includes(q) ||
        task.status.toLowerCase().includes(q) ||
        task.notes.toLowerCase().includes(q) ||
        task.time.toLowerCase().includes(q) ||
        (flow?.name ?? "").toLowerCase().includes(q)
      )
    })
  }, [visibleTasks, search, flows])

  const total = searchedTasks.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, totalPages)
  const paginatedTasks = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return searchedTasks.slice(start, start + pageSize)
  }, [searchedTasks, safePage, pageSize])

  const tareaGrupoIdStrings = tareaGrupoIds.map((group) => group.id)

  const resetTaskForm = useCallback((flowId: string) => {
    setTaskFlow(flowId)
    setTaskPreset(CRON_PRESETS[0]?.id ?? "")
    setTaskCronExpression(CRON_PRESETS[0]?.cron ?? "")
    setTaskStatus("Activa")
    setTaskNotes("")
  }, [])

  const openCreate = useCallback(() => {
    const availableFlows = flows.filter((flow) => tareaGrupoIdStrings.includes(flow.groupId))
    resetTaskForm(availableFlows[0]?.id ?? "")
    setModalOpen(true)
  }, [flows, tareaGrupoIdStrings, resetTaskForm])

  useEffect(() => {
    if (!shouldOpenCreate || modalOpen) return

    const requestedFlow = flows.find((flow) => flow.id === requestedFlowId)
    const canCreateForRequestedFlow =
      requestedFlow &&
      tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", requestedFlow.groupId, "tareas.crear")

    if (canCreateForRequestedFlow) {
      resetTaskForm(requestedFlow.id)
      setModalOpen(true)
      return
    }

    if (!requestedFlowId && !modalOpen) {
      openCreate()
    }
  }, [shouldOpenCreate, modalOpen, flows, requestedFlowId, asignaciones, perfiles, currentUserId, openCreate, resetTaskForm])

  const saveTask = useCallback(() => {
    if (!taskFlow) return

    const flow = flows.find((item) => item.id === taskFlow)
    if (!flow) return
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "tareas.crear")) return
    if (!isValidCronExpression(taskCronExpression)) {
      toast.error("Cron invalido", {
        description: "Usa cinco campos, por ejemplo: 0 8 * * *",
      })
      return
    }

    const selectedPreset = CRON_PRESETS.find((preset) => preset.id === taskPreset)

    createTask.mutate({
      flowId: taskFlow,
      frequency: selectedPreset?.label ?? "Personalizada",
      time: taskCronExpression.trim(),
      status: taskStatus,
      notes: taskNotes.trim(),
    })
    setModalOpen(false)
  }, [taskFlow, flows, asignaciones, perfiles, currentUserId, taskCronExpression, taskPreset, createTask, taskStatus, taskNotes])

  const executeTask = useCallback((flowId: string) => {
    const flow = flows.find((item) => item.id === flowId)
    if (!flow) return
    if (!tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar")) return

    createLog.mutate({
      flowId,
      flowName: flow.name,
      mode: "Ejecucion",
      result: "Exitoso",
      message: "Ejecucion desde tarea programada.",
      date: new Date().toLocaleString("es-CO"),
    })
  }, [flows, currentUserId, asignaciones, perfiles, createLog])

  const availableFlows = flows.filter((flow) => tareaGrupoIdStrings.includes(flow.groupId))
  const selectedPreset = CRON_PRESETS.find((preset) => preset.id === taskPreset)

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  return (
    <Panel>
      <SectionHeader
        title="Tareas programadas"
        description="Programa la ejecucion de flujos con presets cron, expresiones personalizadas y estado operativo."
        action={puedeCrearTarea(groupsData, asignaciones, perfiles, currentUserId) && <Button size="sm" onClick={openCreate}>Nueva tarea</Button>}
      />

      <div className="mb-3">
        <SearchInput value={search} onChange={handleSearch} placeholder="Buscar por flujo, frecuencia, estado..." />
      </div>

      <DataTable
        columns={[
          {
            key: "flow",
            header: "Flujo",
            cell: (task: Tarea) => {
              const flow = flows.find((item) => item.id === task.flowId)
              const preset = findCronPresetByCron(task.time)

              return (
                <div>
                  <span className="block font-extrabold text-foreground">{flow?.name ?? "Flujo eliminado"}</span>
                  <span className="block text-xs text-muted-foreground">{flow ? groupName(groupsData, flow.groupId) : ""}</span>
                  {preset ? <span className="block text-xs text-muted-foreground">{preset.label}</span> : null}
                </div>
              )
            },
          },
          { key: "frequency", header: "Programacion", cell: (task: Tarea) => task.frequency },
          {
            key: "time",
            header: "Cron",
            cell: (task: Tarea) => <code className="rounded bg-muted px-2 py-1 text-xs text-foreground">{task.time}</code>,
          },
          {
            key: "status",
            header: "Estado",
            cell: (task: Tarea) => <BadgeStatus variant={task.status === "Activa" ? "green" : "gray"}>{task.status}</BadgeStatus>,
          },
          {
            key: "notes",
            header: "Notas",
            cell: (task: Tarea) => task.notes || <span className="text-muted-foreground">-</span>,
          },
          {
            key: "actions",
            header: "Accion",
            className: "w-1",
            cell: (task: Tarea) => {
              const flow = flows.find((item) => item.id === task.flowId)
              if (!flow) return <span className="text-xs text-muted-foreground">Sin acceso</span>

              return tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar") ? (
                <Button
                  variant="outline"
                  size="xs"
                  className="border-warning/30 text-warning hover:bg-warning/10"
                  onClick={() => executeTask(task.flowId)}
                >
                  Ejecutar
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">Sin acceso</span>
              )
            },
          },
        ]}
        data={paginatedTasks}
        emptyMessage="No hay tareas programadas."
        minWidth="720px"
      />

      <PaginationBar
        page={safePage}
        totalPages={totalPages}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
      />

      <ModalWrapper open={modalOpen} onClose={() => setModalOpen(false)} title="Crear tarea programada" size="default">
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <label className="grid gap-1.5 font-bold text-foreground">
              Flujo
              <NativeSelect value={taskFlow} onChange={(event) => setTaskFlow(event.target.value)}>
                {availableFlows.length === 0 ? (
                  <option value="">Sin flujos disponibles</option>
                ) : availableFlows.map((flow) => (
                  <option key={flow.id} value={flow.id}>{flow.name}</option>
                ))}
              </NativeSelect>
            </label>
            <div className="grid gap-1.5 font-bold text-foreground">
              Preset de cron
              <Select
                value={taskPreset}
                onValueChange={(value) => {
                  const preset = CRON_PRESETS.find((item) => item.id === value)
                  setTaskPreset(value)
                  if (preset) {
                    setTaskCronExpression(preset.cron)
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Selecciona una programacion" />
                </SelectTrigger>
                <SelectContent>
                  {CRON_PRESETS.map((preset) => (
                    <SelectItem key={preset.id} value={preset.id}>
                      {preset.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <label className="grid gap-1.5 font-bold text-foreground">
              Expresion cron
              <Input
                value={taskCronExpression}
                onChange={(event) => setTaskCronExpression(event.target.value)}
                placeholder="0 8 * * *"
              />
            </label>
            <label className="grid gap-1.5 font-bold text-foreground">
              Estado
              <NativeSelect value={taskStatus} onChange={(event) => setTaskStatus(event.target.value)}>
                <option>Activa</option>
                <option>Pausada</option>
              </NativeSelect>
            </label>
          </div>

          <div className="rounded-2xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
            <span className="block font-semibold text-foreground">Ayuda de programacion</span>
            <span className="block">
              {selectedPreset?.description ?? "Puedes usar una expresion cron personalizada de cinco campos."}
            </span>
          </div>

          <label className="grid gap-1.5 font-bold text-foreground">
            Notas
            <Textarea
              value={taskNotes}
              onChange={(event) => setTaskNotes(event.target.value)}
              placeholder="Condiciones, ventanas de ejecucion, observaciones"
            />
          </label>

          <Button className="w-full" onClick={saveTask} disabled={createTask.isPending}>
            {createTask.isPending ? "Guardando..." : "Guardar tarea"}
          </Button>
        </div>
      </ModalWrapper>
    </Panel>
  )
}
