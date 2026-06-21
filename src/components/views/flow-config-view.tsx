"use client"

import dynamic from "next/dynamic"
import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { Info, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { BadgeStatus } from "@/components/badge-status"
import { Panel } from "@/components/panel"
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
  useCreateLog,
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

function detectJsonContext(textUntilCursor: string) {
  const contexts = [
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
  const { currentUserId } = useStore()
  const { data: flow, isPending, error } = useFlow(flowId)
  const { data: flowVersions = [] } = useFlowVersions(flowId)
  const { data: groups = [] } = useGroups()
  const { data: perfiles = [] } = usePerfiles()
  const { data: asignaciones = [] } = useAsignaciones()
  const updateFlowConfig = useUpdateFlowConfig()
  const restoreFlowVersion = useRestoreFlowVersion()
  const createLog = useCreateLog()
  const [jsonContent, setJsonContent] = useState("")
  const [jsonStatus, setJsonStatus] = useState("JSON listo para editar.")
  const [jsonError, setJsonError] = useState(false)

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

  const runTest = useCallback(async () => {
    if (!flow) return

    try {
      const parsed = JSON.parse(jsonContent) as Record<string, unknown>
      createLog.mutate({
        flowId: flow.id,
        flowName: flow.name,
        mode: "Prueba",
        result: "Exitoso",
        message: `Se simulo la ejecucion del flujo con ${(parsed.nodes as unknown[])?.length ?? (parsed.steps as unknown[])?.length ?? 0} paso(s).`,
        date: new Date().toLocaleString("es-CO"),
      })
      setJsonStatus("Prueba ejecutada con la configuracion actual, sin crear una nueva version.")
      setJsonError(false)
      toast.success("Prueba ejecutada", {
        description: `Se registro una prueba para "${flow.name}".`,
      })
    } catch (caughtError) {
      const description = caughtError instanceof Error ? caughtError.message : "Revisa el JSON antes de ejecutar la prueba."
      setJsonStatus(`Error JSON: ${description}`)
      setJsonError(true)
      toast.error("No fue posible ejecutar la prueba", {
        description,
      })
    }
  }, [flow, jsonContent, createLog])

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
      <Panel>
        <div className="flex min-h-[320px] items-center justify-center text-sm text-muted-foreground">
          Cargando flujo...
        </div>
      </Panel>
    )
  }

  if (error || !flow) {
    return (
      <Panel>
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
      </Panel>
    )
  }

  const canEdit = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.editar")
  const canRun = tienePermisoEnGrupo(asignaciones, perfiles, currentUserId ?? "", flow.groupId, "flujos.ejecutar")

  return (
    <Panel className="flex min-h-[calc(100dvh-7rem)] flex-col">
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
            <BadgeStatus variant="gray">{flow.type}</BadgeStatus>
            <BadgeStatus variant={flow.status === "Activo" ? "green" : flow.status === "Pausado" ? "orange" : "gray"}>
              {flow.status}
            </BadgeStatus>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/flows">Volver</Link>
          </Button>
          <Button variant="outline" size="sm" onClick={formatJson}>
            Formatear JSON
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm">
                <Info className="size-4" />
                Ayuda y versiones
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
                                size="xs"
                                onClick={() => restoreVersion(version.id, version.versionNumber)}
                                disabled={restoreFlowVersion.isPending}
                              >
                                Restaurar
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
          {canRun && (
            <Button
              variant="outline"
              size="sm"
              className="border-warning/30 text-warning hover:bg-warning/10"
              onClick={runTest}
              disabled={updateFlowConfig.isPending || restoreFlowVersion.isPending}
            >
              Ejecutar prueba
            </Button>
          )}
          {canEdit && (
            <Button
              size="sm"
              onClick={saveConfig}
              disabled={updateFlowConfig.isPending || restoreFlowVersion.isPending}
            >
              {updateFlowConfig.isPending ? "Guardando..." : "Guardar configuracion"}
            </Button>
          )}
        </div>
      </div>

      <div className="mb-3 rounded-2xl border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        El editor prioriza la sintaxis compacta con <code>steps</code>, <code>each</code>, <code>do</code>, <code>fields</code> y <code>pipe</code>. Monaco te da sugerencias contextuales justo dentro de esos bloques.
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
    </Panel>
  )
}
