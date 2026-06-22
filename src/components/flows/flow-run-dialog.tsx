"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { Button } from "@/components/ui/button"
import type { Flujo } from "@/lib/store"
import { useLaunchFlowRun } from "@/hooks/queries"

type FlowRunDialogProps = {
  flow: Flujo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FlowRunDialog({ flow, open, onOpenChange }: FlowRunDialogProps) {
  const launchFlowRun = useLaunchFlowRun()
  const [createdRunId, setCreatedRunId] = useState<string | null>(null)

  async function handleLaunch() {
    if (!flow) return

    try {
      const result = await launchFlowRun.mutateAsync({
        flowId: flow.id,
      })

      setCreatedRunId(result.runId)
      toast.success("Ejecucion enviada a segundo plano", {
        description: `Centinela resolvio el modo ${result.resolvedMode === "flat" ? "Flat batch" : "Normal"} para "${flow.name}".`,
      })
    } catch (error) {
      toast.error("No fue posible ejecutar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }

  return (
    <ModalWrapper
      open={open}
      onClose={() => {
        setCreatedRunId(null)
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
          <div className="grid gap-2">
            <Button asChild className="w-full">
              <Link href={`/runs/${createdRunId}`}>Ver run creado</Link>
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>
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
