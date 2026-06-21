import "server-only"
import { resolve } from "node:path"
import { type Flow } from "@prisma/client"
import { FlatWorkflowRunner, parseWorkflowDefinition, type FlatRunProfile, WorkflowEngine } from "@centinela/scraping-engine/src/workflow-engine"

type JsonRecord = Record<string, unknown>

export type LaunchFlowRunInput = {
  mode: "graph" | "flat"
  concurrency?: number
  profile?: FlatRunProfile
  outputPath?: string
}

export async function executeFlowRun(flow: Flow, payload: JsonRecord) {
  const workflow = parseWorkflowDefinition(flow.config)

  if (payload.mode === "flat") {
    const result = await new FlatWorkflowRunner(workflow, {
      concurrency: typeof payload.concurrency === "number" ? payload.concurrency : undefined,
      profile: (payload.profile as FlatRunProfile | undefined) ?? "safe",
      outputPath: typeof payload.outputPath === "string" && payload.outputPath ? resolve(payload.outputPath) : undefined,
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
