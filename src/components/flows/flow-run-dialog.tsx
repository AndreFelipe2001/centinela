"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ModalWrapper } from "@/components/modals/modal-wrapper"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  const [profile, setProfile] = useState("balanced")
  const [concurrency, setConcurrency] = useState("20")
  const [outputPath, setOutputPath] = useState("")

  async function handleLaunch() {
    if (!flow) return

    try {
      await launchFlowRun.mutateAsync({
        flowId: flow.id,
        mode,
        profile,
        concurrency: mode === "flat" ? Number(concurrency) || 20 : undefined,
        outputPath: outputPath.trim() || undefined,
      })

      toast.success("Ejecucion completada", {
        description: `El flujo "${flow.name}" se ejecuto correctamente.`,
      })
      onOpenChange(false)
    } catch (error) {
      toast.error("No fue posible lanzar la ejecucion", {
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

          <div className="grid gap-1.5 font-bold text-foreground">
            Perfil
            <Select value={profile} onValueChange={setProfile}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Selecciona el perfil" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="safe">safe</SelectItem>
                <SelectItem value="balanced">balanced</SelectItem>
                <SelectItem value="aggressive">aggressive</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <label className="grid gap-1.5 font-bold text-foreground">
            Concurrencia
            <Input
              type="number"
              min={1}
              value={concurrency}
              onChange={(event) => setConcurrency(event.target.value)}
              disabled={mode !== "flat"}
            />
          </label>

          <label className="grid gap-1.5 font-bold text-foreground">
            Output path opcional
            <Input
              value={outputPath}
              onChange={(event) => setOutputPath(event.target.value)}
              placeholder="artifacts/samai-real-template.xlsx"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
          {mode === "flat"
            ? "Flat mode replica el runner batch del proyecto de scraping, con concurrencia y perfil de reintentos."
            : "Modo normal ejecuta el workflow completo respetando la configuracion actual del flujo."}
        </div>

        <Button className="w-full" onClick={handleLaunch} disabled={launchFlowRun.isPending}>
          {launchFlowRun.isPending ? "Lanzando..." : "Lanzar ejecucion real"}
        </Button>
      </div>
    </ModalWrapper>
  )
}
