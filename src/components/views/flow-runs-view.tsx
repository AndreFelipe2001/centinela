"use client"

import Link from "next/link"
import { ArrowLeft, Trash2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { BadgeStatus } from "@/components/badge-status"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { DataTable } from "@/components/data-table"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { useBulkDeleteRuns, useDeleteRun, useFlowRuns } from "@/hooks/queries"
import type { ScrapingRun } from "@/lib/store"

function statusVariant(status: ScrapingRun["status"]) {
  switch (status) {
    case "succeeded":
      return "green"
    case "running":
      return "blue"
    case "pending":
      return "orange"
    case "failed":
      return "red"
    default:
      return "gray"
  }
}

export function FlowRunsView({ flowId }: { flowId: string }) {
  const { data: runs = [], isPending } = useFlowRuns(flowId)
  const deleteRun = useDeleteRun()
  const bulkDeleteRuns = useBulkDeleteRuns()
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [runToDelete, setRunToDelete] = useState<string | null>(null)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const allSelected = runs.length > 0 && selectedIds.size === runs.length
  const someSelected = selectedIds.size > 0

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(runs.map((r) => r.id)))
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  async function handleDeleteSingle(runId: string) {
    try {
      await deleteRun.mutateAsync({ flowId, runId })
      toast.success("Run eliminado")
    } catch {
      toast.error("No se pudo eliminar el run")
    } finally {
      setRunToDelete(null)
    }
  }

  async function handleBulkDelete() {
    try {
      await bulkDeleteRuns.mutateAsync({ flowId, ids: Array.from(selectedIds) })
      toast.success(`${selectedIds.size} run(s) eliminados`)
      setSelectedIds(new Set())
    } catch {
      toast.error("No se pudieron eliminar los runs")
    } finally {
      setBulkDeleteOpen(false)
    }
  }

  return (<div className="grid gap-5">

      <div className="flex items-start justify-between gap-3">
        <SectionHeader
          title="Runs del flujo"
          description="Ejecuciones reales y depuraciones de este flujo."
        />
        <Button asChild variant="outline" size="icon-sm" title="Volver al flujo" aria-label="Volver al flujo">
          <Link href={`/flows/${flowId}`}>
            <ArrowLeft className="size-4" />
          </Link>
        </Button>
      </div>

      {someSelected && (
        <div className="mb-3 flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={toggleSelectAll}
              className="size-4"
            />
            {allSelected ? "Deseleccionar todos" : `Seleccionar todos (${runs.length})`}
          </label>
          <span className="text-xs text-muted-foreground">{selectedIds.size} seleccionado(s)</span>
          <Button
            size="xs"
            variant="destructive"
            onClick={() => setBulkDeleteOpen(true)}
            disabled={bulkDeleteRuns.isPending}
          >
            <Trash2 className="mr-1 size-3" />
            Eliminar seleccionados
          </Button>
        </div>
      )}

      <DataTable
        columns={[
          {
            key: "select",
            header: allSelected ? "▣" : "☐",
            cell: (run) => (
              <input
                type="checkbox"
                checked={selectedIds.has(run.id)}
                onChange={() => toggleSelect(run.id)}
                className="size-4"
              />
            ),
            enableSorting: false,
          },
          {
            key: "id",
            header: "Run",
            cell: (run) => (
              <div>
                <strong className="block text-foreground">{run.id.slice(0, 12)}</strong>
              </div>
            ),
          },
          {
            key: "executionKind",
            header: "Tipo",
            cell: (run) => run.executionKind === "debug" ? "Depuracion" : "Real",
          },
          {
            key: "resolvedMode",
            header: "Modo resuelto",
            cell: (run) => run.resolvedMode === "flat" ? "Flat batch" : "Normal",
          },
          {
            key: "browserMode",
            header: "Navegador",
            cell: (run) => run.browserMode === "headful" ? "Visible" : "Segundo plano",
          },
          {
            key: "status",
            header: "Estado",
            cell: (run) => <BadgeStatus variant={statusVariant(run.status)}>{run.status}</BadgeStatus>,
          },
          {
            key: "createdAt",
            header: "Creado",
            cell: (run) => new Date(run.createdAt).toLocaleString("es-CO"),
          },
          {
            key: "actions",
            header: "Acciones",
            cell: (run) => (
              <div className="flex items-center gap-1">
                <Link href={`/flows/${flowId}/runs/${run.id}`} className="text-sm font-bold text-primary hover:underline">
                  Ver
                </Link>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => setRunToDelete(run.id)}
                  disabled={deleteRun.isPending}
                  title="Eliminar run"
                  aria-label="Eliminar run"
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            ),
          },
        ]}
        data={runs}
        emptyMessage={isPending ? "Cargando runs..." : "No hay runs para este flujo."}
        minWidth="920px"
      />

      <ConfirmActionDialog
        open={runToDelete !== null}
        title="Eliminar run"
        description="Se eliminara este run y todos sus artefactos, tareas de ejecucion, versiones de export y archivos fisicos. Esta accion no se puede deshacer."
        confirmLabel="Eliminar"
        onOpenChange={(open) => { if (!open) setRunToDelete(null) }}
        onConfirm={() => runToDelete && handleDeleteSingle(runToDelete)}
      />

      <ConfirmActionDialog
        open={bulkDeleteOpen}
        title="Eliminar runs seleccionados"
        description={`Se eliminaran ${selectedIds.size} run(s) y todos sus artefactos, tareas de ejecucion, versiones de export y archivos fisicos. Esta accion no se puede deshacer.`}
        confirmLabel="Eliminar todo"
        onOpenChange={(open) => { if (!open) setBulkDeleteOpen(false) }}
        onConfirm={handleBulkDelete}
      />
    
  </div>)
}
