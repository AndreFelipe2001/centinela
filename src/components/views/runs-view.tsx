"use client"

import Link from "next/link"
import { BadgeStatus } from "@/components/badge-status"
import { DataTable } from "@/components/data-table"
import { SectionHeader } from "@/components/section-header"
import { useRuns } from "@/hooks/queries"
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

export function RunsView() {
  const { data: runs = [], isPending } = useRuns()

  return (<>

      <SectionHeader
        title="Runs"
        description="Seguimiento principal de ejecuciones reales y depuraciones de flujos."
      />

      <DataTable
        columns={[
          {
            key: "id",
            header: "Run",
            cell: (run) => (
              <div>
                <strong className="block text-foreground">{run.id.slice(0, 12)}</strong>
                <span className="block text-xs text-muted-foreground">{run.flowId ?? "Sin flow"}</span>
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
            header: "Detalle",
            cell: (run) => (
              <Link href={`/runs/${run.id}`} className="text-sm font-bold text-primary hover:underline">
                Ver run
              </Link>
            ),
          },
        ]}
        data={runs}
        emptyMessage={isPending ? "Cargando runs..." : "No hay runs registrados."}
        minWidth="920px"
      />
    
  </>)
}
