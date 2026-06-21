"use client"

import { useCallback, useMemo, useState } from "react"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { BadgeStatus } from "@/components/badge-status"
import { DataTable } from "@/components/data-table"
import { Panel } from "@/components/panel"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { useAsignaciones, useClearLogs, useLogs, usePerfiles } from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import type { Log } from "@/lib/store"
import { useStore } from "@/lib/store"

export function LogsView() {
  const { currentUserId } = useStore()
  const { data: logs = [] } = useLogs()
  const { data: asignaciones = [] } = useAsignaciones()
  const { data: perfiles = [] } = usePerfiles()
  const clearLogs = useClearLogs()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const canView = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.ver")
  const canClear = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.limpiar")

  const displayLogs = useMemo(() => {
    return canView ? logs.slice().reverse() : []
  }, [logs, canView])

  const clearLogsAction = useCallback(() => {
    clearLogs.mutate()
    setConfirmOpen(false)
  }, [clearLogs])

  return (
    <Panel>
      <SectionHeader
        title="Historial de ejecuciones"
        description="Resultado de pruebas y ejecuciones simuladas."
        action={
          canClear && displayLogs.length > 0 ? (
            <Button
              variant="outline"
              size="sm"
              className="border-destructive/30 text-destructive hover:bg-destructive/10"
              onClick={() => setConfirmOpen(true)}
            >
              Limpiar historial
            </Button>
          ) : undefined
        }
      />

      <DataTable
        columns={[
          {
            key: "flow",
            header: "Flujo",
            cell: (log: Log) => (
              <div>
                <span className="block font-extrabold text-foreground">{log.flowName}</span>
                <span className="block text-xs text-muted-foreground">{log.message}</span>
              </div>
            ),
          },
          {
            key: "mode",
            header: "Modo",
            cell: (log: Log) => <BadgeStatus variant={log.mode === "Prueba" ? "orange" : "blue"}>{log.mode}</BadgeStatus>,
          },
          {
            key: "result",
            header: "Resultado",
            cell: (log: Log) => <BadgeStatus variant={log.result === "Exitoso" ? "green" : "red"}>{log.result}</BadgeStatus>,
          },
          {
            key: "date",
            header: "Fecha",
            cell: (log: Log) => log.date,
          },
        ]}
        data={displayLogs}
        emptyMessage="No hay ejecuciones registradas."
        minWidth="620px"
      />

      <ConfirmActionDialog
        open={confirmOpen}
        title="Limpiar historial"
        description="Se eliminaran todos los registros del historial de ejecuciones. Esta accion no se puede deshacer."
        confirmLabel="Limpiar"
        onOpenChange={setConfirmOpen}
        onConfirm={clearLogsAction}
      />
    </Panel>
  )
}
