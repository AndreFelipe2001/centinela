import "server-only"
import { resolve } from "node:path"
import { type Flow } from "@prisma/client"
import { FlatWorkflowRunner, parseWorkflowDefinition, type FlatRunProfile, WorkflowEngine } from "@centinela/scraping-engine/src/workflow-engine"

type JsonRecord = Record<string, unknown>
const DEFAULT_SCRAPING_OUTPUT_ROOT = process.env.SCRAPING_OUTPUT_ROOT?.trim() || "artifacts"

export type LaunchFlowRunInput = {
  mode: "graph" | "flat"
  concurrency?: number
  profile?: FlatRunProfile
  outputPath?: string
}

function toJsonRecord(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {}
  }

  return value as JsonRecord
}

function normalizePathSegment(value: string) {
  return value.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim() || "flow"
}

function getFlowOutputDirectory(flowId: string) {
  return resolve(DEFAULT_SCRAPING_OUTPUT_ROOT, normalizePathSegment(flowId))
}

function buildExecutableFlowConfig(flow: Flow) {
  const config = toJsonRecord(flow.config)

  if ("steps" in config) {
    return {
      ...config,
      id: typeof config.id === "string" && config.id.trim() ? config.id : flow.id,
      name: typeof config.name === "string" && config.name.trim() ? config.name : flow.name,
      out: typeof config.out === "string" && config.out.trim() ? config.out : getFlowOutputDirectory(flow.id),
      vars: toJsonRecord(config.vars),
    }
  }

  const output = toJsonRecord(config.output)

  return {
    ...config,
    id: typeof config.id === "string" && config.id.trim() ? config.id : flow.id,
    name: typeof config.name === "string" && config.name.trim() ? config.name : flow.name,
    output: {
      ...output,
      directory:
        typeof output.directory === "string" && output.directory.trim()
          ? output.directory
          : getFlowOutputDirectory(flow.id),
    },
  }
}

function resolveRunOutputPath(flowId: string, outputPath?: string) {
  const trimmed = outputPath?.trim()
  if (!trimmed) {
    return undefined
  }

  return resolve(getFlowOutputDirectory(flowId), trimmed)
}

export async function executeFlowRun(flow: Flow, payload: JsonRecord) {
  const workflow = parseWorkflowDefinition(buildExecutableFlowConfig(flow))
  const resolvedOutputPath =
    typeof payload.outputPath === "string" ? resolveRunOutputPath(flow.id, payload.outputPath) : undefined

  if (payload.mode === "flat") {
    const result = await new FlatWorkflowRunner(workflow, {
      concurrency: typeof payload.concurrency === "number" ? payload.concurrency : undefined,
      profile: (payload.profile as FlatRunProfile | undefined) ?? "safe",
      outputPath: resolvedOutputPath,
    }).run()

    return {
      outputFiles: [result.outputPath, ...result.results.flatMap((item) => item.artifacts)],
      extractionResult: result as JsonRecord,
    }
  }

  const context = await new WorkflowEngine(workflow).run()

  return {
    outputFiles: context.outputs.files,
    extractionResult: {
      workflowId: workflow.id,
      runId: context.runId,
      traces: context.traces,
      variables: context.variables,
      outputFiles: context.outputs.files,
    } as JsonRecord,
  }
}
