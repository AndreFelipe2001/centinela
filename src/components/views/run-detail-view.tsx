"use client"

import Link from "next/link"
import { BadgeStatus } from "@/components/badge-status"
import { Button } from "@/components/ui/button"
import { useRun } from "@/hooks/queries"

function statusVariant(status: string) {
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

function getArtifactLabel(artifact: {
  kind: string
  data: Record<string, unknown>
}) {
  const filename = artifact.data.filename
  return typeof filename === "string" && filename.length > 0 ? filename : artifact.kind
}

function getArtifactDownloadHref(runId: string, artifactId: string) {
  return `/api/runs/${runId}/artifacts/${artifactId}`
}

export function RunDetailView({ runId }: { runId: string }) {
  const { data: run, isPending, error } = useRun(runId)

  if (isPending) {
    return (
      <div className="text-sm text-muted-foreground">Cargando run...</div>
      
    )
  }

  if (!run || error) {
    return (
      
        <div className="grid gap-3">
          <div className="text-sm text-muted-foreground">
            {error instanceof Error ? error.message : "No fue posible cargar el run."}
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/runs">Volver a runs</Link>
          </Button>
        </div>
      
    )
  }

  return (
    <div className="grid gap-6">

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <Link href="/runs" className="hover:text-foreground">Runs</Link>
            <span>/</span>
            <span>{run.id}</span>
          </div>
          <div>
            <h1 className="text-2xl font-black text-foreground">{run.flowName ?? "Run sin flow"}</h1>
            <p className="text-sm text-muted-foreground">
              {run.executionKind === "debug" ? "Depuracion visible" : "Ejecucion real en segundo plano"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <BadgeStatus variant={statusVariant(run.status)}>{run.status}</BadgeStatus>
            <BadgeStatus variant="blue">{run.resolvedMode === "flat" ? "Flat batch" : "Normal"}</BadgeStatus>
            <BadgeStatus variant="gray">{run.browserMode === "headful" ? "Visible" : "Headless"}</BadgeStatus>
          </div>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link href="/runs">Volver</Link>
        </Button>
      </div>

      <div>
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Resumen</h2>
        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <span className="text-muted-foreground">Modo solicitado</span><span>{run.requestedMode}</span>
          <span className="text-muted-foreground">Modo resuelto</span><span>{run.resolvedMode}</span>
          <span className="text-muted-foreground">Intentos</span><span>{run.attemptCount}</span>
          <span className="text-muted-foreground">Inicio</span><span>{run.startedAt ? new Date(run.startedAt).toLocaleString("es-CO") : "Pendiente"}</span>
          <span className="text-muted-foreground">Fin</span><span>{run.finishedAt ? new Date(run.finishedAt).toLocaleString("es-CO") : "Pendiente"}</span>
        </div>
      </div>

      {run.errorMessage ? (
        <div>
          <h2 className="text-xs font-bold uppercase tracking-widest text-red-600 mb-2">Error</h2>
          <p className="text-sm text-red-600">{run.errorMessage}</p>
        </div>
      ) : null}

      <div>
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Artifacts</h2>
        {run.artifacts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aun no hay artifacts registrados.</p>
        ) : (
          <div className="grid gap-3">
            {run.artifacts.map((artifact) => (
              <div key={artifact.id} className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-foreground">{getArtifactLabel(artifact)}</strong>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{artifact.contentType}</span>
                  <Button asChild variant="outline" size="sm">
                    <a href={getArtifactDownloadHref(run.id, artifact.id)}>
                      Descargar
                    </a>
                  </Button>
                </div>
                {artifact.content ? (
                  <pre className="mt-3 max-h-52 overflow-auto rounded-lg bg-[#13211b] p-3 text-xs text-[#d6f0de] w-full">
                    {artifact.content}
                  </pre>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Resultado</h2>
        <pre className="max-h-[420px] overflow-auto rounded-lg bg-[#13211b] p-3 text-xs text-[#d6f0de]">
          {JSON.stringify(run.extractionResult ?? run.data ?? {}, null, 2)}
        </pre>
      </div>
    </div>)
}
