"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { loader } from "@monaco-editor/react"
import { useCallback, useEffect, useState } from "react"
import {
  Activity,
  ArrowLeft,
  Bug,
  FolderClock,
  Info,
  Play,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  WandSparkles,
  Workflow,
} from "lucide-react"
import { toast } from "sonner"
import { BadgeStatus } from "@/components/badge-status"
import { FlowDebugDialog } from "@/components/flows/flow-debug-dialog"
import { FlowRunDialog } from "@/components/flows/flow-run-dialog"
import { FlowDiagramModal } from "@/components/modals/flow-diagram-modal"
import { SelectorBuilderModal } from "@/components/modals/selector-builder-modal"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  useAsignaciones,
  useFlow,
  useFlowVersions,
  useGroups,
  usePerfiles,
  useRestoreFlowVersion,
  useUpdateFlowConfig,
} from "@/hooks/queries"
import {
  compactStepCatalog,
  flowJsonSchema,
  flowJsonSnippets,
} from "@/lib/flow-editor-config"
import { createSampleFlowConfig } from "@/lib/flow-config"
import { groupName, tienePermisoEnGrupo } from "@/lib/permissions"
import { useStore } from "@/lib/store"

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[520px] items-center justify-center rounded-2xl border border-border bg-muted text-sm text-muted-foreground">
      Cargando editor...
    </div>
  ),
})

let monacoConfigured = false
let monacoLoaderConfigured = false

type MonacoModule = typeof import("monaco-editor")
type MonacoWithJson = MonacoModule & {
  languages: MonacoModule["languages"] & {
    json: {
      jsonDefaults: {
        setDiagnosticsOptions: (options: unknown) => void
      }
    }
  }
}

if (!monacoLoaderConfigured) {
  loader.config({
    paths: {
      vs: "/monaco/vs",
    },
  })
  monacoLoaderConfigured = true
}

function detectJsonContext(textUntilCursor: string) {
  const contexts = [
    { name: "export-diff", index: textUntilCursor.lastIndexOf('"diff"') },
    { name: "export-cleanup", index: textUntilCursor.lastIndexOf('"cleanup"') },
    { name: "export-download", index: textUntilCursor.lastIndexOf('"download"') },
    { name: "export-persist", index: textUntilCursor.lastIndexOf('"persist"') },
    { name: "export-options", index: textUntilCursor.lastIndexOf('"options"') },
    { name: "email-attachments", index: textUntilCursor.lastIndexOf('"attachments"') },
    { name: "email", index: textUntilCursor.lastIndexOf('"email"') },
    { name: "pipe", index: textUntilCursor.lastIndexOf('"pipe"') },
    { name: "fields", index: textUntilCursor.lastIndexOf('"fields"') },
    { name: "do", index: textUntilCursor.lastIndexOf('"do"') },
    { name: "steps", index: textUntilCursor.lastIndexOf('"steps"') },
  ]

  const current = contexts
    .filter((entry) => entry.index >= 0)
    .sort((left, right) => right.index - left.index)[0]

  return current?.name ?? "root"
}

function configureMonaco(monaco: MonacoModule) {
  if (monacoConfigured) return

  const monacoJson = monaco as unknown as MonacoWithJson

  monacoJson.languages.json.jsonDefaults.setDiagnosticsOptions({
    validate: true,
    allowComments: false,
    enableSchemaRequest: false,
    schemaValidation: "error",
    schemas: [
      {
        uri: "centinela://schemas/flow-config.json",
        fileMatch: ["*"],
        schema: flowJsonSchema,
      },
    ],
  })

  monaco.languages.registerCompletionItemProvider("json", {
    provideCompletionItems(model: any, position: any) {
      const textUntilCursor = model.getValueInRange({
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      })

      const context = detectJsonContext(textUntilCursor)
      const word = model.getWordUntilPosition(position)
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      }

      const suggestions = flowJsonSnippets
        .filter((snippet) => snippet.context === context || snippet.context === "root")
        .map((snippet, index) => ({
          label: snippet.label,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: snippet.insertText,
          documentation: snippet.documentation,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          sortText: `0${index}`,
        }))

      return { suggestions }
    },
  })

  monacoConfigured = true
}

function formatVersionDate(value: string) {
  return new Date(value).toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  })
}

export function FlowConfigView({ flowId }: { flowId: string }) {
  const { currentUserId, currentUserIsAdmin } = useStore()
  const { data: flow, isPending, error } = useFlow(flowId)
  const { data: flowVersions = [] } = useFlowVersions(flowId)
  const { data: groups = [] } = useGroups()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const updateFlowConfig = useUpdateFlowConfig()
  const restoreFlowVersion = useRestoreFlowVersion()
  const [jsonContent, setJsonContent] = useState("")
  const [jsonStatus, setJsonStatus] = useState("JSON listo para editar.")
  const [jsonError, setJsonError] = useState(false)
  const [runDialogOpen, setRunDialogOpen] = useState(false)
  const [debugDialogOpen, setDebugDialogOpen] = useState(false)
  const [selectorDialogOpen, setSelectorDialogOpen] = useState(false)
  const [diagramDialogOpen, setDiagramDialogOpen] = useState(false)

  useEffect(() => {
    if (!flow) return

    setJsonContent(JSON.stringify(flow.config ?? createSampleFlowConfig(flow), null, 2))
    setJsonStatus("JSON listo para editar.")
    setJsonError(false)
  }, [flow])

  const saveConfig = useCallback(async () => {
    if (!flow) return

    try {
      const parsed = JSON.parse(jsonContent) as Record<string, unknown>
      const savedFlow = await updateFlowConfig.mutateAsync({ id: flow.id, config: parsed })
      const latestVersionNumber = (flowVersions[0]?.versionNumber ?? 0) + 1

      setJsonContent(JSON.stringify(savedFlow.config ?? parsed, null, 2))
      setJsonStatus(`JSON valido y guardado correctamente. Se creo la version ${latestVersionNumber}.`)
      setJsonError(false)
      toast.success("Configuracion guardada", {
        description: `Los cambios del flujo "${flow.name}" quedaron registrados.`,
      })
    } catch (caughtError) {
      const description = caughtError instanceof Error ? caughtError.message : "Revisa el contenido antes de intentarlo de nuevo."
      setJsonStatus(`Error JSON: ${description}`)
      setJsonError(true)
      toast.error("No fue posible guardar la configuracion", {
        description,
      })
    }
  }, [flow, jsonContent, updateFlowConfig, flowVersions])

  const formatJson = useCallback(() => {
    try {
      setJsonContent(JSON.stringify(JSON.parse(jsonContent), null, 2))
      setJsonStatus("JSON formateado correctamente.")
      setJsonError(false)
    } catch (caughtError) {
      setJsonStatus(`No se puede formatear: ${(caughtError as Error).message}`)
      setJsonError(true)
    }
  }, [jsonContent])

  const restoreVersion = useCallback(async (versionId: string, versionNumber: number) => {
    if (!flow) return

    try {
      const restored = await restoreFlowVersion.mutateAsync({ flowId: flow.id, versionId })
      setJsonContent(JSON.stringify(restored.config ?? {}, null, 2))
      setJsonStatus(`Se restablecio la configuracion desde la version ${versionNumber}.`)
      setJsonError(false)
      toast.success("Version restaurada", {
        description: `La configuracion del flujo "${flow.name}" fue restablecida.`,
      })
    } catch (caughtError) {
      toast.error("No fue posible restaurar la version", {
        description: caughtError instanceof Error ? caughtError.message : "Intenta nuevamente en unos segundos.",
      })
    }
  }, [flow, restoreFlowVersion])

  if (isPending) {
    return (
      <div className="flex min-h-[320px] items-center justify-center text-sm text-muted-foreground">
          Cargando flujo...
        </div>
      
    )
  }

  if (error || !flow) {
    return (
      
        <div className="grid gap-4">
          <div>
            <h2 className="text-xl font-bold text-foreground">No fue posible cargar el flujo</h2>
            <p className="text-sm text-muted-foreground">
              {error instanceof Error ? error.message : "El flujo no existe o no tienes permisos para verlo."}
            </p>
          </div>
          <div>
            <Button asChild variant="outline">
              <Link href="/flows">Volver a flujos</Link>
            </Button>
          </div>
        </div>
      
    )
  }

  const canEdit = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.configurar", currentUserIsAdmin)
  const canRun = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar", currentUserIsAdmin)
  const canDebug = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.depurar", currentUserIsAdmin)
  const canViewRuns = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "ejecuciones.ver", currentUserIsAdmin)

  return (<>

      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <Link href="/flows" className="hover:text-foreground">Flujos</Link>
            <span>/</span>
            <span>{flow.name}</span>
          </div>
          <div>
            <h1 className="text-2xl font-black text-foreground">{flow.name}</h1>
            <p className="text-sm text-muted-foreground">{flow.description || "Sin descripcion"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <BadgeStatus variant="blue">{groupName(groups, flow.groupId)}</BadgeStatus>
            <BadgeStatus variant={flow.status === "Activo" ? "green" : flow.status === "Pausado" ? "orange" : "gray"}>
              {flow.status}
            </BadgeStatus>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="icon-sm" title="Volver a flujos" aria-label="Volver a flujos">
            <Link href="/flows">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          {canViewRuns && (
            <Button asChild variant="outline" size="icon-sm" title="Ver runs del flujo" aria-label="Ver runs del flujo">
              <Link href={`/flows/${flowId}/runs`}>
                <Activity className="size-4" />
              </Link>
            </Button>
          )}
          <Button
            variant="outline"
            size="icon-sm"
            onClick={formatJson}
            title="Formatear JSON"
            aria-label="Formatear JSON"
          >
            <WandSparkles className="size-4" />
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon-sm"
                title="Ayuda, validacion y versiones"
                aria-label="Ayuda, validacion y versiones"
              >
                <Info className="size-4" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-full sm:max-w-xl">
              <SheetHeader>
                <SheetTitle>Ayuda del editor</SheetTitle>
                <SheetDescription>
                    Validacion, sintaxis compacta y restauracion de versiones del flujo.
                </SheetDescription>
              </SheetHeader>

              <div className="grid min-h-0 flex-1 gap-4 overflow-auto px-6 pb-6">
                <section className="rounded-2xl border border-border bg-muted/40 p-4">
                  <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Validacion</h2>
                  <p
                    className={`mt-2 text-sm ${
                      jsonError
                        ? "text-[#84281e]"
                        : jsonStatus.includes("valido") || jsonStatus.includes("formateado") || jsonStatus.includes("Prueba") || jsonStatus.includes("restablecio")
                          ? "text-[#225431]"
                          : "text-muted-foreground"
                    }`}
                  >
                    {jsonStatus}
                  </p>
                </section>

                <section className="rounded-2xl border border-border bg-muted/40 p-4">
                  <div className="flex items-center gap-2">
                    <Sparkles className="size-4 text-primary" />
                    <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Ayudas del editor</h2>
                  </div>
                  <ul className="mt-3 grid gap-2 text-sm text-muted-foreground">
                    <li>Usa `compact-workflow-template` para arrancar con la sintaxis corta.</li>
                    <li>Centinela completa automaticamente `id`, `name` y la carpeta de salida usando el flujo actual.</li>
                    <li>Usa `step-resource` para referenciar un recurso template y evitar repetir `template`, `param` y `values`.</li>
                    <li>Usa `export-persisted` o `export-persisted-diff` para guardar filas en BD y reconstruir descargas.</li>
                    <li>`compareBy` define la identidad del registro y es obligatorio si activas `persist.enabled`.</li>
                    <li>`download.source: "database"` permite descargar el export desde la ultima version persistida.</li>
                    <li>`cleanup.deleteFileAfterRun: "when_persisted_or_emailed"` elimina el archivo cuando ya quedo persistido o enviado.</li>
                    <li>El diff avanzado agrega una columna `Estado registro` y puede resaltar celdas cambiadas en XLSX.</li>
                    <li>Usa `step-email-with-resource` para enviar correos usando recursos tipo `email` y la configuracion SMTP global.</li>
                    <li>Los adjuntos automáticos del nodo `email` pueden tomar `exports: "last"` o `exports: "all"`.</li>
                    <li>El nodo `email` acepta `retryAttempts` y para notificaciones finales se recomienda `onError: "continue"` para no detener el flow.</li>
                    <li>Los recursos solo se resuelven si pertenecen al mismo grupo del flujo.</li>
                    <li>Dentro de `steps`, Monaco te sugiere pasos como `open`, `make`, `each`, `extract`, `export` y mas.</li>
                    <li>Dentro de `do`, te sugiere pasos anidados listos para loops o flujos repetitivos.</li>
                    <li>Dentro de `fields` y `pipe`, te completa estructuras y transformaciones frecuentes.</li>
                  </ul>
                </section>

                <section className="rounded-2xl border border-border bg-muted/40 p-4">
                  <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Pasos compactos</h2>
                  <div className="mt-3 grid gap-3">
                    {compactStepCatalog.map((step) => (
                      <div key={step.type} className="rounded-xl border border-border bg-background/80 p-3">
                        <strong className="block text-sm text-foreground">{step.type}</strong>
                        <span className="block text-sm text-muted-foreground">{step.description}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-border bg-muted/40 p-4">
                  <h2 className="text-sm font-black uppercase tracking-widest text-foreground">Versiones</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Historial para reestablecer la configuracion de este flujo.
                  </p>
                  <div className="mt-3 grid gap-3">
                    {flowVersions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border bg-background/70 p-4 text-sm text-muted-foreground">
                        Aun no hay versiones guardadas. La primera aparecera cuando guardes la configuracion.
                      </div>
                    ) : (
                      flowVersions.map((version) => (
                        <div key={version.id} className="rounded-xl border border-border bg-background/80 p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <strong className="block text-sm text-foreground">Version {version.versionNumber}</strong>
                              <span className="block text-xs text-muted-foreground">
                                {formatVersionDate(version.createdAt)}
                              </span>
                              <span className="block text-xs text-muted-foreground">
                                {version.createdByUserName ? `Por ${version.createdByUserName}` : "Autor no disponible"}
                              </span>
                            </div>
                            {canEdit && (
                              <Button
                                variant="outline"
                                size="icon-xs"
                                onClick={() => restoreVersion(version.id, version.versionNumber)}
                                disabled={restoreFlowVersion.isPending}
                                title={`Restaurar version ${version.versionNumber}`}
                                aria-label={`Restaurar version ${version.versionNumber}`}
                              >
                                <RotateCcw className="size-3" />
                              </Button>
                            )}
                          </div>
                          <pre className="mt-3 max-h-40 overflow-auto rounded-lg bg-[#13211b] p-2 text-xs leading-relaxed text-[#d6f0de]">
                            {JSON.stringify(version.config, null, 2)}
                          </pre>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            </SheetContent>
          </Sheet>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setSelectorDialogOpen(true)}
            title="Selector avanzado"
            aria-label="Selector avanzado"
          >
            <Search className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setDiagramDialogOpen(true)}
            title="Diagrama del flujo"
            aria-label="Diagrama del flujo"
          >
            <Workflow className="size-4" />
          </Button>
          {canRun && (
            <Button
              variant="outline"
              size="icon-sm"
              className="border-warning/30 text-warning hover:bg-warning/10"
              onClick={() => setRunDialogOpen(true)}
              disabled={updateFlowConfig.isPending || restoreFlowVersion.isPending}
              title="Ejecutar flujo real"
              aria-label="Ejecutar flujo real"
            >
              <Play className="size-4" />
            </Button>
          )}
          {canDebug && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setDebugDialogOpen(true)}
              disabled={updateFlowConfig.isPending || restoreFlowVersion.isPending}
              title="Depurar flujo"
              aria-label="Depurar flujo"
            >
              <Bug className="size-4" />
            </Button>
          )}
          {canEdit && (
            <Button
              size="icon-sm"
              onClick={saveConfig}
              disabled={updateFlowConfig.isPending || restoreFlowVersion.isPending}
              title={updateFlowConfig.isPending ? "Guardando configuracion" : "Guardar configuracion"}
              aria-label={updateFlowConfig.isPending ? "Guardando configuracion" : "Guardar configuracion"}
            >
              {updateFlowConfig.isPending ? <FolderClock className="size-4 animate-pulse" /> : <Save className="size-4" />}
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-[70dvh] flex-1 overflow-hidden rounded-2xl border border-border">
        <MonacoEditor
          height="70dvh"
          defaultLanguage="json"
          language="json"
          theme="vs-dark"
          value={jsonContent}
          beforeMount={configureMonaco}
          onChange={(value) => setJsonContent(value ?? "")}
          options={{
            automaticLayout: true,
            minimap: { enabled: false },
            fontSize: 14,
            formatOnPaste: true,
            formatOnType: true,
            quickSuggestions: true,
            scrollBeyondLastLine: false,
            suggestOnTriggerCharacters: true,
            wordWrap: "on",
            tabSize: 2,
            readOnly: !canEdit,
            padding: { top: 16, bottom: 16 },
          }}
        />
      </div>

      <FlowRunDialog
        flow={flow}
        open={runDialogOpen}
        onOpenChange={setRunDialogOpen}
      />
      <FlowDebugDialog
        flow={flow}
        open={debugDialogOpen}
        onOpenChange={setDebugDialogOpen}
      />
      <SelectorBuilderModal
        open={selectorDialogOpen}
        onClose={() => setSelectorDialogOpen(false)}
      />
      <FlowDiagramModal
        open={diagramDialogOpen}
        onClose={() => setDiagramDialogOpen(false)}
        jsonContent={jsonContent}
      />
    
  </>)
}
