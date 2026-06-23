"use client"

import Link from "next/link"
import { useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { Button } from "@/components/ui/button"
import { useDebugFlowRun } from "@/hooks/queries"
import type { Flujo } from "@/lib/store"

type FlowDebugDialogProps = {
  flow: Flujo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FlowDebugDialog({ flow, open, onOpenChange }: FlowDebugDialogProps) {
  const debugFlowRun = useDebugFlowRun()
  const [createdRunId, setCreatedRunId] = useState<string | null>(null)

  async function handleDebug() {
    if (!flow) return

    try {
      const result = await debugFlowRun.mutateAsync({ flowId: flow.id })
      setCreatedRunId(result.runId)
      toast.success("Depuracion completada", {
        description: `El flujo "${flow.name}" se ejecuto en modo visible.`,
      })
    } catch (error) {
      toast.error("No fue posible depurar el flujo", {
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
      title={flow ? `Depurar ${flow.name}` : "Depurar flujo"}
      size="default"
    >
      <div className="grid gap-4">
        <div className="rounded-2xl border border-border bg-muted/40 px-3 py-3 text-sm text-muted-foreground">
          Esta accion abre un navegador visible y ejecuta el flujo en modo <strong className="text-foreground">Normal</strong> para que puedas observar el paso a paso. No usa optimizaciones batch.
        </div>

        {createdRunId ? (
          <div className="grid gap-2">
            <Button asChild className="w-full">
              <Link href={`/flows/${flow!.id}/runs/${createdRunId}`}>Ver run de depuracion</Link>
            </Button>
            <Button variant="outline" className="w-full" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
          </div>
        ) : (
          <Button className="w-full" onClick={handleDebug} disabled={debugFlowRun.isPending}>
            {debugFlowRun.isPending ? "Depurando..." : "Depurar flujo"}
          </Button>
        )}
      </div>
    </ModalWrapper>
  )
}
