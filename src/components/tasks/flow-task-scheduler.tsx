"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { BadgeStatus } from "@/components/badge-status"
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
import { useCreateTask, useDeleteTask, useTasks, useUpdateTask } from "@/hooks/queries"
import { CRON_PRESETS, findCronPresetByCron, isValidCronExpression } from "@/lib/task-schedules"
import type { Flujo } from "@/lib/store"

type FlowTaskSchedulerProps = {
  flow: Flujo | null
  open: boolean
  onOpenChange: (open: boolean) => void
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function FlowTaskScheduler({
  flow,
  open,
  onOpenChange,
  canCreate,
  canEdit,
  canDelete,
}: FlowTaskSchedulerProps) {
  const { data: tasks = [] } = useTasks()
  const createTask = useCreateTask()
  const updateTask = useUpdateTask()
  const deleteTask = useDeleteTask()
  const [taskPreset, setTaskPreset] = useState(CRON_PRESETS[0]?.id ?? "")
  const [taskCronExpression, setTaskCronExpression] = useState(CRON_PRESETS[0]?.cron ?? "")
  const [taskStatus, setTaskStatus] = useState("Activa")
  const [taskNotes, setTaskNotes] = useState("")

  const resetForm = useCallback(() => {
    setTaskPreset(CRON_PRESETS[0]?.id ?? "")
    setTaskCronExpression(CRON_PRESETS[0]?.cron ?? "")
    setTaskStatus("Activa")
    setTaskNotes("")
  }, [])

  useEffect(() => {
    if (open) {
      resetForm()
    }
  }, [open, flow?.id, resetForm])

  const flowTasks = useMemo(() => {
    if (!flow) return []
    return tasks.filter((task) => task.flowId === flow.id)
  }, [tasks, flow])

  const selectedPreset = CRON_PRESETS.find((preset) => preset.id === taskPreset)

  const handleCreate = useCallback(async () => {
    if (!flow || !canCreate) return

    if (!isValidCronExpression(taskCronExpression)) {
      toast.error("Cron invalido", {
        description: "Usa cinco campos, por ejemplo: 0 8 * * *",
      })
      return
    }

    try {
      await createTask.mutateAsync({
        flowId: flow.id,
        frequency: selectedPreset?.label ?? "Personalizada",
        time: taskCronExpression.trim(),
        status: taskStatus,
        notes: taskNotes.trim(),
      })

      toast.success("Programacion creada", {
        description: `El flujo "${flow.name}" ya tiene una nueva ejecucion programada.`,
      })
      resetForm()
    } catch (error) {
      toast.error("No fue posible guardar la programacion", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [flow, canCreate, taskCronExpression, selectedPreset, taskStatus, taskNotes, createTask, resetForm])

  const toggleTaskStatus = useCallback(async (taskId: string, currentStatus: string) => {
    if (!canEdit) return

    const nextStatus = currentStatus === "Activa" ? "Pausada" : "Activa"

    try {
      await updateTask.mutateAsync({ id: taskId, status: nextStatus })
      toast.success(`Programacion ${nextStatus === "Activa" ? "activada" : "pausada"}`, {
        description: "El cambio se aplico correctamente.",
      })
    } catch (error) {
      toast.error("No fue posible actualizar la programacion", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [canEdit, updateTask])

  const removeTask = useCallback(async (taskId: string) => {
    if (!canDelete) return

    try {
      await deleteTask.mutateAsync(taskId)
      toast.success("Programacion eliminada", {
        description: "La expresion cron fue retirada de este flujo.",
      })
    } catch (error) {
      toast.error("No fue posible eliminar la programacion", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [canDelete, deleteTask])

  return (
    <ModalWrapper
      open={open}
      onClose={() => onOpenChange(false)}
      title={flow ? `Programar ${flow.name}` : "Programar flujo"}
      size="large"
    >
      <div className="grid gap-5">
        <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3">
          <span className="block text-sm font-semibold text-foreground">Programaciones del flujo</span>
          <span className="block text-sm text-muted-foreground">
            Configura varias expresiones cron para este flujo y controla si quedan activas o pausadas.
          </span>
        </div>

        <div className="grid gap-4 rounded-3xl border border-border bg-background/70 p-4">
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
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
              Estado inicial
              <NativeSelect value={taskStatus} onChange={(event) => setTaskStatus(event.target.value)}>
                <option>Activa</option>
                <option>Pausada</option>
              </NativeSelect>
            </label>

            <label className="grid gap-1.5 font-bold text-foreground sm:col-span-2">
              Expresion cron
              <Input
                value={taskCronExpression}
                onChange={(event) => setTaskCronExpression(event.target.value)}
                placeholder="0 8 * * *"
              />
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

          <Button className="w-full" onClick={handleCreate} disabled={!canCreate || createTask.isPending}>
            {createTask.isPending ? "Guardando..." : "Agregar programacion"}
          </Button>
        </div>

        <div className="grid gap-3">
          <span className="text-sm font-semibold text-foreground">Listado actual</span>
          {flowTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
              Este flujo aun no tiene cronjobs programados.
            </div>
          ) : flowTasks.map((task) => {
            const preset = findCronPresetByCron(task.time)

            return (
              <div key={task.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-background/70 px-4 py-3">
                <div className="flex items-start justify-between gap-3 max-sm:flex-col">
                  <div>
                    <span className="block font-semibold text-foreground">{preset?.label ?? task.frequency}</span>
                    <code className="mt-1 inline-block rounded bg-muted px-2 py-1 text-xs text-foreground">{task.time}</code>
                    {task.notes ? <span className="mt-2 block text-sm text-muted-foreground">{task.notes}</span> : null}
                  </div>
                  <BadgeStatus variant={task.status === "Activa" ? "green" : "gray"}>{task.status}</BadgeStatus>
                </div>

                <div className="flex gap-2 max-sm:flex-col">
                  {canEdit ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleTaskStatus(task.id, task.status)}
                      disabled={updateTask.isPending}
                    >
                      {task.status === "Activa" ? "Pausar" : "Activar"}
                    </Button>
                  ) : null}
                  {canDelete ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-destructive/30 text-destructive hover:bg-destructive/10"
                      onClick={() => removeTask(task.id)}
                      disabled={deleteTask.isPending}
                    >
                      Eliminar
                    </Button>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </ModalWrapper>
  )
}
