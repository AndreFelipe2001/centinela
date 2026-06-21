"use client"

import { useCallback, useState } from "react"
import { ConfirmActionDialog } from "@/components/confirm-action-dialog"
import { BadgeStatus } from "@/components/badge-status"
import { DataTable } from "@/components/data-table"
import { PaginationBar } from "@/components/pagination-bar"
import { Panel } from "@/components/panel"
import { SearchInput } from "@/components/search-input"
import { SectionHeader } from "@/components/section-header"
import { Button } from "@/components/ui/button"
import { useAsignaciones, useClearLogs, useLogsPaginated, usePerfiles } from "@/hooks/queries"
import { tienePermisoGlobal } from "@/lib/permissions"
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination"
import type { Log } from "@/lib/store"
import { useStore } from "@/lib/store"

export function LogsView() {
  const { currentUserId } = useStore()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  const [search, setSearch] = useState("")
  const { data: paginated, isLoading } = useLogsPaginated(page, pageSize, search)
  const { data: asignaciones = [] } = useAsignaciones()
  const { data: perfiles = [] } = usePerfiles()
  const clearLogs = useClearLogs()
  const [confirmOpen, setConfirmOpen] = useState(false)

  const canView = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.ver")
  const canClear = tienePermisoGlobal(asignaciones, perfiles, currentUserId ?? "", "ejecuciones.limpiar")

  const logs = paginated?.data ?? []
  const total = paginated?.total ?? 0
  const totalPages = paginated?.totalPages ?? 0

  const displayLogs = canView ? logs : []

  const clearLogsAction = useCallback(() => {
    clearLogs.mutate()
    setConfirmOpen(false)
  }, [clearLogs])

  const handleSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  return (
    <Panel>
      <SectionHeader
        title="Historial de ejecuciones"
        description="Resultado de pruebas y ejecuciones simuladas."
        action={
          canClear && total > 0 ? (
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

      <div className="mb-3">
        <SearchInput value={search} onChange={handleSearch} placeholder="Buscar por flujo, mensaje, modo..." />
      </div>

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
        emptyMessage={isLoading ? "Cargando..." : "No hay ejecuciones registradas."}
        minWidth="620px"
      />

      <PaginationBar
        page={page}
        totalPages={totalPages}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => { setPageSize(s); setPage(1) }}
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
