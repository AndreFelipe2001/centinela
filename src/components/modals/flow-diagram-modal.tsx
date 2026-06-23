"use client"

import { useCallback, useMemo, useRef } from "react"
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  MarkerType,
  Handle,
  Position,
  type NodeProps,
} from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import {
  ArrowRight,
  Clock,
  Database,
  Download,
  Globe,
  ImageDown,
  Keyboard,
  Layers,
  Mail,
  MousePointerClick,
  Repeat,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ModalWrapper } from "./modal-wrapper"

/* ─── Tipos ─────────────────────────────────────────── */

type FieldEntry = {
  name: string
  selector: string
  pipe: string[]
}

type ParsedStep = {
  id: string
  index: number
  type: string
  title: string
  summary: string
  alias?: string
  each?: string
  fields?: FieldEntry[]
  config: Record<string, unknown>
  children?: ParsedStep[]
}

type StepNodeData = {
  step: ParsedStep
  color: string
  depth: number
  path: string
}

/* ─── Colores por tipo ──────────────────────────────── */

const stepColors: Record<string, string> = {
  open:    "#3b82f6",
  extract: "#22c55e",
  fields:  "#22c55e",
  click:   "#f59e0b",
  type:    "#f59e0b",
  each:    "#a855f7",
  make:    "#6b7280",
  from:    "#6b7280",
  export:  "#14b8a6",
  out:     "#14b8a6",
  email:   "#ef4444",
  wait:    "#6b7280",
  pipe:    "#eab308",
}

function stepColor(type: string): string {
  return stepColors[type] ?? "#8b8b8b"
}

function stepIcon(type: string): React.ReactNode {
  switch (type) {
    case "open":    return <Globe className="size-4" />
    case "fields":
    case "extract": return <Database className="size-4" />
    case "click":   return <MousePointerClick className="size-4" />
    case "type":    return <Keyboard className="size-4" />
    case "each":    return <Repeat className="size-4" />
    case "make":
    case "from":    return <Layers className="size-4" />
    case "export":
    case "out":     return <Download className="size-4" />
    case "email":   return <Mail className="size-4" />
    case "wait":    return <Clock className="size-4" />
    case "pipe":    return <ArrowRight className="size-4" />
    default:        return <ArrowRight className="size-4" />
  }
}

/* ─── Parseo del JSON ───────────────────────────────── */

function parseFields(obj: Record<string, unknown>): FieldEntry[] | undefined {
  const raw = obj["fields"]
  if (!raw || typeof raw !== "object") return undefined

  const entries: FieldEntry[] = []
  for (const [name, value] of Object.entries(raw)) {
    if (typeof value === "string") {
      entries.push({ name, selector: value, pipe: [] })
    } else if (value && typeof value === "object") {
      const v = value as Record<string, unknown>
      let sel = ""
      let pipe: string[] = []
      if (typeof v["selector"] === "string") sel = v["selector"]
      if (Array.isArray(v["pipe"])) pipe = v["pipe"].filter((p): p is string => typeof p === "string")
      entries.push({ name, selector: sel, pipe })
    }
  }
  return entries.length > 0 ? entries : undefined
}

function parseStep(raw: unknown, index: number): ParsedStep {
  const obj = (raw ?? {}) as Record<string, unknown>
  const keys = Object.keys(obj)

  const known = ["open", "extract", "click", "type", "each", "make", "from", "export", "email", "wait", "out", "fields", "pipe"]
  const stepType = keys.find((k) => known.includes(k)) ?? "unknown"
  const value = obj[stepType]

  const alias = typeof obj["as"] === "string" ? obj["as"] : undefined
  const each  = typeof obj["each"] === "string" ? obj["each"] : undefined

  let title = stepType
  let summary = ""
  const config: Record<string, unknown> = {}

  switch (stepType) {
    case "open": {
      title = "Abrir pagina"
      summary = String(value ?? "")
      config["URL"] = String(value ?? "")
      if (obj["wait"]) config["Esperar"] = String(obj["wait"])
      if (obj["timeout"]) config["Timeout"] = String(obj["timeout"]) + "ms"
      break
    }
    case "fields":
    case "extract": {
      title = "Extraer datos"
      const mode = obj["mode"]
      if (mode) config["Modo"] = String(mode)
      const onError = obj["onError"]
      if (onError) config["Al fallar"] = String(onError)
      break
    }
    case "click": {
      title = "Clic"
      summary = String(value ?? "")
      config["Selector"] = String(value ?? "")
      break
    }
    case "type": {
      title = "Escribir"
      config["Selector"] = String(obj["type"] ?? "")
      config["Valor"] = String(value ?? "")
      break
    }
    case "each": {
      title = "Repetir"
      summary = each ? `por cada ${each}` : ""
      if (each) config["Iterar"] = each
      const idx = obj["index"]
      if (idx) config["Indice"] = String(idx)
      break
    }
    case "make":
    case "from": {
      title = "Generar datos"
      const tmpl = obj["template"]
      if (tmpl) {
        summary = typeof tmpl === "string" ? tmpl.slice(0, 60) : "template"
        config["Template"] = typeof tmpl === "string" ? tmpl : JSON.stringify(tmpl)
      }
      const param = obj["param"]
      if (param) config["Parametro"] = String(param)
      const values = obj["values"]
      if (Array.isArray(values)) config["Valores"] = `${values.length} valor(es)`
      break
    }
    case "export":
    case "out": {
      title = "Exportar"
      const fn = obj["file"]
      if (fn) config["Archivo"] = String(fn)
      const exp = obj["export"]
      if (exp) config["Desde"] = String(exp)
      const opts = obj["options"] as Record<string, unknown> | undefined
      if (opts?.persist) {
        const p = opts.persist as Record<string, unknown>
        config["Persistir"] = p["enabled"] ? "Si" : "No"
        if (p["compareBy"]) config["Comparar por"] = Array.isArray(p["compareBy"]) ? p["compareBy"].join(", ") : String(p["compareBy"])
      }
      if (opts?.diff) {
        const d = opts.diff as Record<string, unknown>
        config["Diff"] = d["enabled"] ? "Si" : "No"
      }
      break
    }
    case "email": {
      title = "Enviar email"
      const email = value as Record<string, unknown> | undefined
      if (email) {
        if (email["subject"]) config["Asunto"] = String(email["subject"])
        if (email["toResourceIds"]) {
          const ids = email["toResourceIds"]
          config["Destinatarios"] = Array.isArray(ids) ? `${ids.length} recurso(s)` : String(ids)
        }
        if (email["attachments"]) {
          const att = email["attachments"] as Record<string, unknown> | undefined
          const paths = att?.["paths"]
          config["Adjuntos"] = Array.isArray(paths) ? `${paths.length} archivo(s)` : "Si"
        }
        if (email["onError"]) config["Al fallar"] = String(email["onError"])
        if (email["retryAttempts"]) config["Reintentos"] = String(email["retryAttempts"])
      }
      break
    }
    case "wait": {
      title = "Esperar"
      summary = String(value ?? "") + "ms"
      config["Duracion"] = String(value ?? "") + "ms"
      break
    }
    default: {
      title = stepType
      summary = typeof value === "string" ? value : JSON.stringify(value)
      break
    }
  }

  const fields = parseFields(obj)

  let children: ParsedStep[] | undefined
  if (stepType === "each" && Array.isArray(obj["do"])) {
    children = obj["do"].map((s: unknown, i: number) => parseStep(s, i))
  }

  return {
    id: `step-${index}`,
    index: index + 1,
    type: stepType,
    title,
    summary,
    alias,
    each,
    fields,
    config,
    children,
  }
}

function parseSteps(raw: unknown): ParsedStep[] {
  return Array.isArray(raw) ? raw.map((s, i) => parseStep(s, i)) : []
}

/* ─── Construccion de nodos y aristas ───────────────── */

const NODE_W = 260
const LOOP_X = 300
const NODE_GAP = 24

function calcNodeH(step: ParsedStep): number {
  let h = 60
  if (step.fields && step.fields.length > 0) h += 24 + step.fields.length * 28
  if (Object.keys(step.config).length > 0) h += 8 + Object.keys(step.config).length * 24
  return h
}

function buildGraph(
  steps: ParsedStep[],
  depth: number = 0,
  parentPath: string = "",
  startY: number = 0,
): { nodes: Node[]; edges: Edge[]; totalHeight: number; childAreas: { path: string; y: number; h: number }[] } {
  const allNodes: Node[] = []
  const edges: Edge[] = []
  const childAreas: { path: string; y: number; h: number }[] = []
  let y = startY

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i]!
    const path = parentPath ? `${parentPath}.${step.id}` : step.id
    const color = stepColor(step.type)
    const isLoop = step.type === "each"
    const hasChildren = step.children && step.children.length > 0
    const nodeH = calcNodeH(step)

    allNodes.push({
      id: path,
      type: "stepNode",
      position: { x: depth > 0 ? LOOP_X : 0, y },
      data: { step, color, depth, path } satisfies StepNodeData,
      deletable: false,
    })

    y += nodeH + NODE_GAP

    if (hasChildren && step.children) {
      const kidResult = buildGraph(step.children, depth + 1, path, y + 20)

      const padY = y
      const kidW = LOOP_X + NODE_W + 40
      const kidH = kidResult.totalHeight - y + 40

      allNodes.push({
        id: `${path}-group`,
        type: "groupBox",
        position: { x: 0, y: padY },
        data: { label: `Loop: ${step.each ?? ""}`, w: kidW, h: kidH, color },
        deletable: false,
        draggable: false,
        selectable: false,
      })

      edges.push({
        id: `${path}-enter`,
        source: path,
        target: kidResult.nodes[0]!.id,
        type: "smoothstep",
        animated: true,
        style: { stroke: color },
        markerEnd: { type: MarkerType.ArrowClosed, color },
      })

      for (const kn of kidResult.nodes) allNodes.push(kn)
      for (const ke of kidResult.edges) edges.push(ke)

      const lastKidId = kidResult.nodes[kidResult.nodes.length - 1]!.id
      edges.push({
        id: `${lastKidId}-exit`,
        source: lastKidId,
        target: path,
        type: "smoothstep",
        animated: true,
        style: { stroke: color },
        markerEnd: { type: MarkerType.ArrowClosed, color },
      })

      y = kidResult.totalHeight + 40
      childAreas.push({ path, y: padY, h: kidH })
    }

    if (i > 0) {
      const prevPath = parentPath ? `${parentPath}.${steps[i - 1]!.id}` : steps[i - 1]!.id
      edges.push({
        id: `${prevPath}->${path}`,
        source: prevPath,
        target: path,
        type: "smoothstep",
        animated: true,
        markerEnd: { type: MarkerType.ArrowClosed, color: "#666" },
        style: { stroke: "#666" },
      })
    }
  }

  return { nodes: allNodes, edges, totalHeight: y, childAreas }
}

function parseFlowConfig(jsonString: string): { nodes: Node[]; edges: Edge[] } {
  try {
    const config = JSON.parse(jsonString)
    const steps = parseSteps(config?.steps)
    const result = buildGraph(steps, 0, "")
    return { nodes: result.nodes, edges: result.edges }
  } catch {
    return { nodes: [], edges: [] }
  }
}

/* ─── Componentes de nodo ───────────────────────────── */

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-2 text-[11px]">
      <span className="shrink-0 font-semibold text-muted-foreground min-w-[72px]">{label}:</span>
      <span className="text-foreground break-all leading-snug">{value}</span>
    </div>
  )
}

function FieldRow({ name, selector, pipe }: FieldEntry) {
  return (
    <div className="text-[11px] leading-relaxed">
      <div className="flex items-center gap-1.5">
        <span className="font-semibold text-foreground">{name}</span>
        {pipe.length > 0 && (
          <span className="truncate text-[10px] text-muted-foreground" title={pipe.join(" → ")}>
            ↳ pipe({pipe.length})
          </span>
        )}
      </div>
      <code className="block truncate rounded bg-background/60 px-1.5 py-0.5 text-[10px] text-muted-foreground font-mono">
        {selector}
      </code>
    </div>
  )
}

function StepNode({ data }: NodeProps) {
  const { step, color } = data as StepNodeData
  const isLoop = step.type === "each"
  const hasChildren = step.children && step.children.length > 0

  return (
    <div
      className={cn(
        "rounded-xl border-2 bg-card shadow-sm transition-shadow hover:shadow-md",
        hasChildren && "border-dashed",
      )}
      style={{ borderColor: color, width: NODE_W }}
    >
      <Handle type="target" position={Position.Top} className="!bg-border !size-2.5" />

      <div className="flex items-center gap-2.5 px-3 pt-2.5 pb-2">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white"
          style={{ backgroundColor: color }}
        >
          {step.index}
        </span>
        <span className="shrink-0" style={{ color }}>{stepIcon(step.type)}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-bold text-foreground">{step.title}</span>
            {hasChildren && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#e8daf5] px-1.5 py-0.5 text-[9px] font-extrabold text-[#6a21a5]">
                <Repeat className="size-2.5" />
                loop
              </span>
            )}
          </div>
          {step.alias && <span className="block truncate text-[10px] text-muted-foreground font-mono">as: {step.alias}</span>}
        </div>
      </div>

      {step.summary && (
        <p className="truncate px-3 pb-1 text-[11px] text-muted-foreground italic" title={step.summary}>
          {step.summary}
        </p>
      )}

      {Object.keys(step.config).length > 0 && (
        <div className="border-t border-border/40 px-3 py-1.5 grid gap-1">
          {Object.entries(step.config).map(([k, v]) => (
            <ConfigRow key={k} label={k} value={String(v)} />
          ))}
        </div>
      )}

      {step.fields && step.fields.length > 0 && (
        <div className="border-t border-border/40 px-3 py-1.5">
          <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Campos ({step.fields.length})
          </div>
          <div className="grid gap-1.5 max-h-[180px] overflow-y-auto pr-1">
            {step.fields.map((f) => <FieldRow key={f.name} {...f} />)}
          </div>
        </div>
      )}

      <Handle type="source" position={Position.Bottom} className="!bg-border !size-2.5" />
    </div>
  )
}

function GroupBoxNode({ data }: NodeProps) {
  const d = data as { label: string; w: number; h: number; color: string }
  return (
    <div
      className="pointer-events-none rounded-2xl border-2 border-dashed bg-muted/5"
      style={{ width: d.w, height: d.h, borderColor: d.color }}
    >
      <div
        className="ml-3 mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold"
        style={{ backgroundColor: d.color + "20", color: d.color }}
      >
        <Repeat className="size-3" />
        {d.label || "Loop"}
      </div>
    </div>
  )
}

const nodeTypes = { stepNode: StepNode, groupBox: GroupBoxNode }

/* ─── Export helpers ────────────────────────────────── */

async function exportPng(container: HTMLElement | null) {
  if (!container) return
  const flowEl = container.querySelector(".react-flow") as HTMLElement | null
  if (!flowEl) { toast.error("No se encontro el diagrama"); return }

  const { toPng } = await import("html-to-image")

  const sheets = document.styleSheets
  const disabled: (HTMLStyleElement | HTMLLinkElement)[] = []
  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i]!
    try { sheet.cssRules } catch {
      const node = sheet.ownerNode
      if (node && "disabled" in node) {
        (node as HTMLStyleElement | HTMLLinkElement).disabled = true
        disabled.push(node as HTMLStyleElement | HTMLLinkElement)
      }
    }
  }

  try {
    const dataUrl = await toPng(flowEl, {
      backgroundColor: "#ffffff",
      pixelRatio: 4,
      cacheBust: true,
    })
    const link = document.createElement("a")
    link.download = "diagrama-flujo.png"
    link.href = dataUrl
    link.click()
    toast.success("Diagrama exportado como PNG")
  } catch {
    toast.error("No fue posible exportar el PNG")
  } finally {
    for (const el of disabled) el.disabled = false
  }
}

/* ─── Modal principal ───────────────────────────────── */

export function FlowDiagramModal({
  open,
  onClose,
  jsonContent,
}: {
  open: boolean
  onClose: () => void
  jsonContent: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseFlowConfig(jsonContent), [jsonContent])

  return (
    <ModalWrapper open={open} onClose={onClose} title="Diagrama del flujo" size="large">
      <div className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Visualizacion paso a paso del flujo. Los pasos dentro de un loop se muestran agrupados
            en un recuadro punteado.
          </p>
          <div className="flex gap-2 shrink-0">
            <Button variant="outline" size="sm" onClick={() => exportPng(containerRef.current)}>
              <ImageDown className="size-4" />
              PNG
            </Button>
          </div>
        </div>

        {parsed.nodes.length === 0 ? (
          <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-dashed border-border bg-muted/20 text-sm text-muted-foreground">
            No se encontraron pasos en el JSON. Revisa que el contenido tenga un arreglo `steps` valido.
          </div>
        ) : (
          <div
            ref={containerRef}
            className="h-[580px] rounded-xl border border-border overflow-hidden"
            style={{ contain: "strict" }}
          >
            <ReactFlow
              nodes={parsed.nodes}
              edges={parsed.edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.3 }}
              nodesDraggable={false}
              nodesFocusable={false}
              edgesFocusable={false}
              panOnDrag
              zoomOnScroll
              minZoom={0.2}
              maxZoom={2.5}
              proOptions={{ hideAttribution: true }}
            >
              <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="#444" />
              <Controls showInteractive={false} className="!rounded-lg !border-border !shadow-sm" />
              <MiniMap
                nodeStrokeColor="#555"
                nodeColor={(n) => (n.data as StepNodeData)?.color ?? "#8b8b8b"}
                className="!rounded-lg !border-border !shadow-sm"
                maskColor="rgba(0,0,0,0.15)"
              />
            </ReactFlow>
          </div>
        )}

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1"><Globe className="size-3" style={{ color: stepColors.open }} /> Abrir</span>
          <span className="flex items-center gap-1"><Database className="size-3" style={{ color: stepColors.extract }} /> Extraer</span>
          <span className="flex items-center gap-1"><MousePointerClick className="size-3" style={{ color: stepColors.click }} /> Clic</span>
          <span className="flex items-center gap-1"><Keyboard className="size-3" style={{ color: stepColors.type }} /> Escribir</span>
          <span className="flex items-center gap-1"><Repeat className="size-3" style={{ color: stepColors.each }} /> Repetir</span>
          <span className="flex items-center gap-1"><Layers className="size-3" style={{ color: stepColors.make }} /> Generar</span>
          <span className="flex items-center gap-1"><Download className="size-3" style={{ color: stepColors.export }} /> Exportar</span>
          <span className="flex items-center gap-1"><Mail className="size-3" style={{ color: stepColors.email }} /> Email</span>
          <span className="flex items-center gap-1"><Clock className="size-3" style={{ color: stepColors.wait }} /> Espera</span>
        </div>
      </div>
    </ModalWrapper>
  )
}
