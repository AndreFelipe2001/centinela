"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { Flujo } from "@/lib/store"
import { useLaunchFlowRun } from "@/hooks/queries"

type FlowRunDialogProps = {
  flow: Flujo | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FlowRunDialog({ flow, open, onOpenChange }: FlowRunDialogProps) {
  const launchFlowRun = useLaunchFlowRun()
  const [mode, setMode] = useState<"graph" | "flat">("flat")

  async function handleLaunch() {
    if (!flow) return

    try {
      await launchFlowRun.mutateAsync({
        flowId: flow.id,
        mode,
      })

      toast.success("Ejecucion completada", {
        description: `El flujo "${flow.name}" finalizo correctamente.`,
      })
      onOpenChange(false)
    } catch (error) {
      toast.error("No fue posible ejecutar el flujo", {
        description: error instanceof Error ? error.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }

  return (
    <ModalWrapper
      open={open}
      onClose={() => onOpenChange(false)}
      title={flow ? `Ejecutar ${flow.name}` : "Ejecutar flujo"}
      size="default"
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <div className="grid gap-1.5 font-bold text-foreground">
            Modo
            <Select value={mode} onValueChange={(value) => setMode(value as "graph" | "flat")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecciona el modo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="graph">Normal</SelectItem>
                <SelectItem value="flat">Flat batch</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {mode === "flat"
            ? `Flat mode usa el perfil ${flow?.defaultRunProfile ?? "balanced"} y concurrencia ${flow?.defaultConcurrency ?? 1} definidas en el flujo.`
            : "Modo normal ejecuta el workflow completo y guarda los artifacts en la carpeta del flujo."}
        </div>

        <Button className="w-full" onClick={handleLaunch} disabled={launchFlowRun.isPending}>
          {launchFlowRun.isPending ? "Ejecutando..." : "Ejecutar flujo"}
        </Button>
      </div>
    </ModalWrapper>
  )
}
