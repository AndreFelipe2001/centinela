"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { Button } from "@/components/ui/button"
import { BadgeStatus } from "@/components/badge-status"
import type { Flujo } from "@/lib/store"
import { useLaunchFlowRun, useRun } from "@/hooks/queries"

type FlowRunDialogProps = {
  flow: Flujo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FlowRunDialog({ flow, open, onOpenChange }: FlowRunDialogProps) {
  const launchFlowRun = useLaunchFlowRun()
  const [createdRunId, setCreatedRunId] = useState<string | null>(null)
  const [resolvedMode, setResolvedMode] = useState<"graph" | "flat" | null>(null)
  const completionNotified = useRef(false)

  const { data: run } = useRun(createdRunId ?? "", flow?.id ?? "", {
    enabled: Boolean(createdRunId),
  })

  useEffect(() => {
    if (!run || completionNotified.current) return
    if (run.status === "succeeded") {
      completionNotified.current = true
      toast.success("Ejecucion completada", {
        description: `El flujo "${flow?.name}" se ejecuto correctamente en modo ${resolvedMode === "flat" ? "Flat batch" : "Normal"}.`,
      })
    } else if (run.status === "failed") {
      completionNotified.current = true
      toast.error("Ejecucion fallida", {
        description: run.errorMessage ?? `El flujo "${flow?.name}" fallo durante la ejecucion.`,
      })
    }
  }, [run?.status, run?.errorMessage, flow?.name, resolvedMode])

  useEffect(() => {
    if (!open) {
      setCreatedRunId(null)
      setResolvedMode(null)
      completionNotified.current = false
    }
  }, [open])

  async function handleLaunch() {
    if (!flow) return

    try {
      const result = await launchFlowRun.mutateAsync({
        flowId: flow.id,
      })

      setCreatedRunId(result.runId)
      setResolvedMode(result.resolvedMode)
    } catch (error) {
      toast.error("No fue posible ejecutar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }

  const isPolling = createdRunId && run && (run.status === "pending" || run.status === "running")
  const isFinished = run && (run.status === "succeeded" || run.status === "failed" || run.status === "cancelled")

  return (
    <ModalWrapper
      open={open}
      onClose={() => {
        setCreatedRunId(null)
        setResolvedMode(null)
        completionNotified.current = false
        onOpenChange(false)
      }}
      title={flow ? `Ejecutar ${flow.name}` : "Ejecutar flujo"}
      size="default"
    >
      <div className="grid gap-4">
        <div className="rounded-2xl border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
          Centinela elegira automaticamente entre <strong className="text-foreground">Normal</strong> y <strong className="text-foreground">Flat batch</strong> segun la estructura del flujo. Esta ejecucion corre en segundo plano y nunca abre un navegador visible.
        </div>

        <div className="rounded-2xl border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
          Si el modo resuelto es Flat batch, se usara el perfil <strong className="text-foreground">{flow?.defaultRunProfile ?? "balanced"}</strong> y concurrencia <strong className="text-foreground">{flow?.defaultConcurrency ?? 1}</strong> definidas en el flujo.
        </div>

        {createdRunId ? (
          <div className="grid gap-3">
            {isPolling && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-border border-t-foreground" />
                Ejecutando en segundo plano...
              </div>
            )}
            {isFinished && (
              <div className="flex items-center gap-2">
                <BadgeStatus variant={run.status === "succeeded" ? "green" : "red"}>
                  {run.status === "succeeded" ? "Completado" : "Fallido"}
                </BadgeStatus>
                {resolvedMode && (
                  <BadgeStatus variant="blue">
                    {resolvedMode === "flat" ? "Flat batch" : "Normal"}
                  </BadgeStatus>
                )}
              </div>
            )}
            {run?.errorMessage && (
              <p className="text-sm text-red-600">{run.errorMessage}</p>
            )}
            <Button asChild className="w-full">
               <Link href={`/flows/${flow!.id}/runs/${createdRunId}`}>Ver run</Link>
            </Button>
            <Button variant="outline" className="w-full" onClick={() => {
              setCreatedRunId(null)
              setResolvedMode(null)
              completionNotified.current = false
              onOpenChange(false)
            }}>
              Cerrar
            </Button>
          </div>
        ) : (
          <Button className="w-full" onClick={handleLaunch} disabled={launchFlowRun.isPending}>
            {launchFlowRun.isPending ? "Encolando..." : "Ejecutar flujo real"}
          </Button>
        )}
      </div>
    </ModalWrapper>
  )
}
