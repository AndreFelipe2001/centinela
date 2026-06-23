import { existsSync, readFileSync, unlinkSync } from "node:fs"
import { extname, resolve } from "node:path"
import { Prisma, type Flow, type Resource } from "@prisma/client"
import { createId } from "@centinela/scraping-engine/packages/shared/src/platform"
import {
  FlatWorkflowRunner,
  parseWorkflowDefinition,
  type ExecutionContext,
  type ExportedOutputFile,
  type FlatRunProfile,
  type WorkflowEmailAttempt,
  type WorkflowEmailEvent,
  type WorkflowEmailMessage,
  WorkflowEngine,
} from "@centinela/scraping-engine/src/workflow-engine"
import { prisma } from "@/lib/prisma"
import { sendResolvedWorkflowEmail, sendWorkflowEmail } from "@/services/email-service"
import {
  buildDownloadPayloadForArtifact,
  cleanupExportFiles,
  persistExportOutputsForRun,
  rebuildExportWorkbooksWithDiff,
} from "@/services/flow-export-service"

type JsonRecord = Record<string, unknown>
type ResourceWithGroups = Resource & { groups: { id: string }[] }

type ExecutionMode = "graph" | "flat"
type ExecutionKind = "real" | "debug"
type BrowserMode = "headless" | "headful"

const DEFAULT_SCRAPING_OUTPUT_ROOT = process.env.SCRAPING_OUTPUT_ROOT?.trim() || "artifacts"

function toJsonRecord(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {}
  }

  return value as JsonRecord
}

function toJsonArray(value: unknown) {
  return Array.isArray(value) ? value : []
}

function isCompactWorkflowConfig(config: JsonRecord) {
  return Array.isArray(config.steps)
}

function toPrismaJson(value: JsonRecord | null | undefined) {
  if (value === undefined) return undefined
  if (value === null) return Prisma.JsonNull
  return value as Prisma.InputJsonValue
}

function normalizePathSegment(value: string) {
  return value.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim() || "flow"
}

function getFlowOutputDirectory(flowId: string) {
  return resolve(DEFAULT_SCRAPING_OUTPUT_ROOT, normalizePathSegment(flowId))
}

function resolveRunOutputPath(flowId: string, outputPath?: string) {
  const trimmed = outputPath?.trim()
  if (!trimmed) {
    return undefined
  }

  return resolve(getFlowOutputDirectory(flowId), trimmed)
}

function buildExecutableFlowConfig(flow: Flow, config: JsonRecord) {
  if (isCompactWorkflowConfig(config)) {
    return {
      ...config,
      id: flow.id,
      name: flow.name,
      out: getFlowOutputDirectory(flow.id),
      vars: toJsonRecord(config.vars),
    }
  }

  const output = toJsonRecord(config.output)

  return {
    ...config,
    id: flow.id,
    name: flow.name,
    output: {
      ...output,
      directory: getFlowOutputDirectory(flow.id),
    },
  }
}

function validateTemplateResource(resource: ResourceWithGroups) {
  if (resource.type !== "template") {
    throw new Error(`El recurso "${resource.name}" no es de tipo template.`)
  }

  const template = resource.templateUrl?.trim()
  const param = resource.param?.trim()
  const values = resource.values.map((value) => value.trim()).filter(Boolean)

  if (!template || !param || values.length === 0) {
    throw new Error(`El recurso "${resource.name}" no tiene una configuracion template valida.`)
  }

  return {
    template,
    param,
    values,
  }
}

async function getAuthorizedTemplateResource(flow: Flow, resourceId: string) {
  const normalizedResourceId = resourceId.trim()

  if (!normalizedResourceId) {
    throw new Error("La referencia al recurso no es valida.")
  }

  const resource = await prisma.resource.findUnique({
    where: { id: normalizedResourceId },
    include: { groups: { select: { id: true } } },
  })

  if (!resource) {
    throw new Error(`El recurso "${normalizedResourceId}" no existe.`)
  }

  if (!flow.groupId || !resource.groups.some((group) => group.id === flow.groupId)) {
    throw new Error(`El recurso "${normalizedResourceId}" no pertenece al grupo del flujo.`)
  }

  return {
    resource,
    ...validateTemplateResource(resource),
  }
}

async function resolveCompactStepResourceReference(flow: Flow, step: JsonRecord) {
  if (step.from !== "resource") {
    return step
  }

  if ("template" in step || "param" in step || "values" in step) {
    throw new Error('Un step con "from": "resource" no puede mezclar "template", "param" o "values" manuales.')
  }

  const resourceConfig = toJsonRecord(step.resource)
  const resourceId = typeof resourceConfig.id === "string" ? resourceConfig.id : ""
  const resolved = await getAuthorizedTemplateResource(flow, resourceId)
  const { resource: _resource, ...restStep } = step

  return {
    ...restStep,
    from: "template",
    template: resolved.template,
    param: resolved.param,
    values: resolved.values,
  }
}

async function resolveCompactStepReferences(flow: Flow, step: JsonRecord): Promise<JsonRecord> {
  const resolvedStep = await resolveCompactStepResourceReference(flow, step)

  if (!Array.isArray(resolvedStep.do)) {
    return resolvedStep
  }

  return {
    ...resolvedStep,
    do: await Promise.all(
      resolvedStep.do.map(async (nestedStep) => resolveCompactStepReferences(flow, toJsonRecord(nestedStep)))
    ),
  }
}

async function resolveFlowRuntimeConfig(flow: Flow) {
  const config = toJsonRecord(flow.config)

  if (!isCompactWorkflowConfig(config)) {
    return config
  }

  const steps = Array.isArray(config.steps) ? config.steps : []

  return {
    ...config,
    steps: await Promise.all(
      steps.map(async (step) => resolveCompactStepReferences(flow, toJsonRecord(step)))
    ),
  }
}

function getCompactFlowSteps(config: JsonRecord) {
  return Array.isArray(config.steps) ? config.steps : []
}

function looksLikeMassiveValueList(values: unknown) {
  return Array.isArray(values) && values.length > 1
}

function looksLikeRepeatedScrapingInput(values: unknown) {
  if (!Array.isArray(values) || values.length < 2) {
    return false
  }

  return values.every((value) => {
    if (typeof value !== "string") {
      return false
    }

    const trimmed = value.trim()
    if (!trimmed) {
      return false
    }

    return (
      /^https?:\/\//i.test(trimmed) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed) ||
      /^[a-z0-9_-]{10,}$/i.test(trimmed) ||
      /^\d{6,}$/.test(trimmed)
    )
  })
}

export function resolveExecutionMode(rawConfig: unknown): ExecutionMode {
  const config = toJsonRecord(rawConfig)

  if (!("steps" in config)) {
    return "graph"
  }

  const steps = getCompactFlowSteps(config)
  const makeVariables = new Set<string>()

  for (const step of steps) {
    const stepRecord = toJsonRecord(step)

    if (
      typeof stepRecord.make === "string" &&
      (looksLikeMassiveValueList(stepRecord.values) || looksLikeRepeatedScrapingInput(stepRecord.values))
    ) {
      makeVariables.add(stepRecord.make)
    }
  }

  for (const step of steps) {
    const stepRecord = toJsonRecord(step)
    const eachTarget = typeof stepRecord.each === "string" ? stepRecord.each : null
    const nestedSteps = Array.isArray(stepRecord.do) ? stepRecord.do : []
    const hasExportInsideLoop = nestedSteps.some((nested) => "export" in toJsonRecord(nested))

    if (!eachTarget) {
      continue
    }

    if (makeVariables.has(eachTarget) || hasExportInsideLoop) {
      return "flat"
    }

    const relatedMake = steps.find((candidate) => toJsonRecord(candidate).make === eachTarget)
    if (
      relatedMake &&
      (
        looksLikeMassiveValueList(toJsonRecord(relatedMake).values) ||
        looksLikeRepeatedScrapingInput(toJsonRecord(relatedMake).values)
      )
    ) {
      return "flat"
    }
  }

  const rootHasExport = steps.some((step) => "export" in toJsonRecord(step))
  const rootHasMassiveEach = steps.some((step) => {
    const stepRecord = toJsonRecord(step)
    return typeof stepRecord.each === "string" && Array.isArray(stepRecord.do) && stepRecord.do.length > 0
  })

  if (rootHasExport && rootHasMassiveEach) {
    return "flat"
  }

  return "graph"
}

function detectContentType(filePath: string) {
  switch (extname(filePath).toLowerCase()) {
    case ".json":
      return "application/json"
    case ".xlsx":
      return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    case ".txt":
      return "text/plain"
    case ".html":
      return "text/html"
    case ".csv":
      return "text/csv"
    case ".pdf":
      return "application/pdf"
    default:
      return "application/octet-stream"
  }
}

function readArtifactContent(filePath: string, contentType: string) {
  if (contentType === "application/json" || contentType.startsWith("text/")) {
    return readFileSync(filePath, "utf8")
  }

  return ""
}

function toRunDto(run: Awaited<ReturnType<typeof prisma.scrapingRun.findFirst>> extends infer T ? NonNullable<T> : never) {
  return {
    id: run.id,
    jobId: run.jobId,
    flowId: run.flowId,
    executionKind: run.executionKind as ExecutionKind,
    requestedMode: run.requestedMode as "auto" | "graph" | "flat",
    resolvedMode: run.resolvedMode as ExecutionMode,
    browserMode: run.browserMode as BrowserMode,
    status: run.status as "pending" | "running" | "succeeded" | "failed" | "cancelled",
    triggerReason: run.triggerReason,
    assignedWorker: run.assignedWorker,
    attemptCount: run.attemptCount,
    errorMessage: run.errorMessage,
    extractionResult: run.extractionResult ? toJsonRecord(run.extractionResult) : null,
    inputPayload: toJsonRecord(run.inputPayload),
    data: run.data ? toJsonRecord(run.data) : null,
    startedAt: run.startedAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
  }
}

function toArtifactDto(artifact: Awaited<ReturnType<typeof prisma.scrapingArtifact.findFirst>> extends infer T ? NonNullable<T> : never) {
  return {
    id: artifact.id,
    runId: artifact.runId,
    kind: artifact.kind,
    contentType: artifact.contentType,
    content: artifact.content,
    data: toJsonRecord(artifact.data),
    createdAt: artifact.createdAt.toISOString(),
  }
}

function getRunEmailEvents(extractionResult: unknown) {
  const root = toJsonRecord(extractionResult)
  const events: WorkflowEmailEvent[] = []

  const collect = (value: unknown) => {
    for (const item of toJsonArray(value)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        continue
      }
      events.push(item as WorkflowEmailEvent)
    }
  }

  collect(root.emailEvents)
  collect(root.postEmailEvents)

  for (const result of toJsonArray(root.results)) {
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      continue
    }
    collect((result as JsonRecord).emailEvents)
  }

  return events
}

function appendManualEmailAttemptsToExtractionResult(
  extractionResult: unknown,
  eventId: string,
  attempts: WorkflowEmailAttempt[],
  finalStatus: "succeeded" | "failed"
) {
  const root = toJsonRecord(extractionResult)

  const updateCollection = (collection: unknown) => {
    if (!Array.isArray(collection)) {
      return false
    }

    const target = collection.find((item) => {
      const record = toJsonRecord(item)
      return record.eventId === eventId
    })

    if (!target || typeof target !== "object" || Array.isArray(target)) {
      return false
    }

    const targetRecord = target as JsonRecord
    const existingAttempts = toJsonArray(targetRecord.attempts)
    targetRecord.attempts = [...existingAttempts, ...attempts] as unknown as JsonRecord[keyof JsonRecord]
    targetRecord.status = finalStatus
    targetRecord.manualRetryCount =
      typeof targetRecord.manualRetryCount === "number" ? targetRecord.manualRetryCount + 1 : 1
    targetRecord.lastManualRetryAt = new Date().toISOString()
    return true
  }

  if (updateCollection(root.emailEvents)) {
    return root
  }

  if (updateCollection(root.postEmailEvents)) {
    return root
  }

  for (const result of toJsonArray(root.results)) {
    if (!result || typeof result !== "object" || Array.isArray(result)) {
      continue
    }

    if (updateCollection((result as JsonRecord).emailEvents)) {
      return root
    }
  }

  throw new Error("No fue posible ubicar el historial del email dentro del run.")
}

async function ensureFlowJob(flow: Flow) {
  const existing = await prisma.scrapingJob.findFirst({
    where: { flowId: flow.id },
    orderBy: { createdAt: "asc" },
  })

  if (existing) {
    return existing
  }

  const source = await prisma.scrapingSource.create({
    data: {
      id: createId("source"),
      name: `Fuente ${flow.name}`,
      type: "browser",
      baseUrl: "",
      data: {
        flowId: flow.id,
      } as Prisma.InputJsonValue,
    },
  })

  return prisma.scrapingJob.create({
    data: {
      id: createId("job"),
      sourceId: source.id,
      flowId: flow.id,
      name: flow.name,
      executionMode: "browser_flow",
      triggerType: "manual",
      data: {
        flowId: flow.id,
      } as Prisma.InputJsonValue,
    },
  })
}

async function persistRunArtifacts(
  runId: string,
  files: string[],
  exportedOutputs: ExportedOutputFile[],
  persistedExportMetadata: Map<string, {
    datasetId?: string
    datasetVersionId?: string
    persisted: boolean
    downloadSource: "file" | "database"
    cleanupPolicy: "never" | "when_persisted_or_emailed"
    compareBy: string[]
    diffEnabled: boolean
    statusColumn: string
    highlightUpdatedCells: boolean
  }>
) {
  if (files.length === 0) {
    return
  }

  await prisma.scrapingArtifact.createMany({
    data: files.map((filePath) => {
      const contentType = detectContentType(filePath)
      const exportMeta = exportedOutputs.find((item) => resolve(item.path) === resolve(filePath))
      const persistedMeta = persistedExportMetadata.get(filePath)
      return {
        id: createId("artifact"),
        runId,
        datasetVersionId: persistedMeta?.datasetVersionId,
        kind:
          contentType === "application/json"
            ? "json"
            : contentType === "application/pdf"
              ? "download"
              : contentType.includes("sheet")
                ? "download"
                : "log",
        location: filePath,
        contentType,
        content: readArtifactContent(filePath, contentType),
        data: {
          filename: filePath.split(/[\\/]/).at(-1) ?? filePath,
          dataVariable: exportMeta?.dataVariable ?? null,
          outputVariable: exportMeta?.outputVariable ?? null,
          downloadSource: persistedMeta?.downloadSource ?? "file",
          persisted: persistedMeta?.persisted ?? false,
          datasetId: persistedMeta?.datasetId ?? null,
          datasetVersionId: persistedMeta?.datasetVersionId ?? null,
        } as Prisma.InputJsonValue,
      }
    }),
  })
}

async function executeFlowRun(
  flow: Flow,
  payload: JsonRecord,
  options: {
    browserMode: BrowserMode
    allowHeadfulFallback: boolean
    resolvedMode: ExecutionMode
    runtimeConfigOverride?: JsonRecord
  }
) {
  const initialRuntimeConfig = options.runtimeConfigOverride ?? await resolveFlowRuntimeConfig(flow)
  let runtimeConfig = initialRuntimeConfig
  let workflow

  try {
    workflow = parseWorkflowDefinition(buildExecutableFlowConfig(flow, runtimeConfig))
  } catch (error) {
    const freshRuntimeConfig = await resolveFlowRuntimeConfig(flow)
    const shouldRetryWithFreshConfig =
      options.runtimeConfigOverride !== undefined &&
      JSON.stringify(freshRuntimeConfig) !== JSON.stringify(runtimeConfig)

    if (!shouldRetryWithFreshConfig) {
      throw error
    }

    runtimeConfig = freshRuntimeConfig
    workflow = parseWorkflowDefinition(buildExecutableFlowConfig(flow, runtimeConfig))
  }

  const resolvedOutputPath =
    typeof payload.outputPath === "string" ? resolveRunOutputPath(flow.id, payload.outputPath) : undefined
  const sendEmailForFlow = async (message: WorkflowEmailMessage, context: ExecutionContext) =>
    sendWorkflowEmail({
      flow,
      context,
      message,
    })

  if (options.resolvedMode === "flat") {
    const result = await new FlatWorkflowRunner(workflow, {
      concurrency: typeof payload.concurrency === "number" ? payload.concurrency : undefined,
      profile: (payload.profile as FlatRunProfile | undefined) ?? "safe",
      outputPath: resolvedOutputPath,
      headless: options.browserMode === "headless",
      allowHeadfulFallback: options.allowHeadfulFallback,
      sendEmail: sendEmailForFlow,
    }).run()

    return {
      outputFiles: [...new Set([result.outputPath, ...result.results.flatMap((item) => item.artifacts), ...(result.postArtifacts ?? [])])],
      exportedOutputs: result.exportedOutputs,
      emailEvents: [...(result.postEmailEvents ?? []), ...result.results.flatMap((item) => item.emailEvents ?? [])],
      extractionResult: result as JsonRecord,
    }
  }

  const context = await new WorkflowEngine(workflow, {
    headless: options.browserMode === "headless",
    allowHeadfulFallback: options.allowHeadfulFallback,
    sendEmail: sendEmailForFlow,
  }).run()

  return {
    outputFiles: context.outputs.files,
    exportedOutputs: context.outputs.exports,
    emailEvents: context.emailEvents ?? [],
    extractionResult: {
      workflowId: workflow.id,
      runId: context.runId,
      traces: context.traces,
      variables: context.variables,
      outputFiles: context.outputs.files,
      exportedOutputs: context.outputs.exports,
      emailEvents: context.emailEvents ?? [],
    } as JsonRecord,
  }
}

export async function enqueueRealFlowRun(
  flow: Flow,
  options?: {
    triggerReason?: "manual" | "schedule"
  }
) {
  const existingRun = await prisma.scrapingRun.findFirst({
    where: {
      flowId: flow.id,
      status: { in: ["pending", "running"] },
    },
  })

  if (existingRun) {
    throw new Error(
      `Ya existe una ejecucion en curso para "${flow.name}". Espera a que termine antes de iniciar una nueva.`
    )
  }

  const job = await ensureFlowJob(flow)
  const runtimeConfig = await resolveFlowRuntimeConfig(flow)
  const resolvedMode = resolveExecutionMode(runtimeConfig)
  const triggerReason = options?.triggerReason ?? "manual"

  const run = await prisma.scrapingRun.create({
    data: {
      id: createId("run"),
      jobId: job.id,
      flowId: flow.id,
      executionKind: "real",
      requestedMode: "auto",
      resolvedMode,
      browserMode: "headless",
      status: "pending",
      triggerReason,
      priority: 50,
      inputPayload: {
        flowId: flow.id,
      } as Prisma.InputJsonValue,
      data: {
        flowName: flow.name,
        defaultRunProfile: flow.defaultRunProfile,
        defaultConcurrency: flow.defaultConcurrency,
      } as Prisma.InputJsonValue,
    },
  })

  await prisma.scrapingExecutionTask.create({
    data: {
      id: createId("task"),
      runId: run.id,
      jobId: job.id,
      type: "browser_flow",
      status: "pending",
      priority: 50,
      attempts: 0,
      maxAttempts: 1,
      payload: {
        flowId: flow.id,
        resolvedMode,
        runtimeConfig,
        profile: flow.defaultRunProfile,
        concurrency: resolvedMode === "flat" ? flow.defaultConcurrency : undefined,
        browserMode: "headless",
        executionKind: "real",
        triggerReason,
      } as Prisma.InputJsonValue,
    },
  })

  return {
    runId: run.id,
    status: run.status,
    resolvedMode,
  }
}

export async function executeDebugFlowRun(flow: Flow) {
  const job = await ensureFlowJob(flow)
  const runtimeConfig = await resolveFlowRuntimeConfig(flow)

  const run = await prisma.scrapingRun.create({
    data: {
      id: createId("run"),
      jobId: job.id,
      flowId: flow.id,
      executionKind: "debug",
      requestedMode: "graph",
      resolvedMode: "graph",
      browserMode: "headful",
      status: "running",
      triggerReason: "debug",
      priority: 50,
      startedAt: new Date(),
      inputPayload: {
        flowId: flow.id,
      } as Prisma.InputJsonValue,
      data: {
        flowName: flow.name,
      } as Prisma.InputJsonValue,
    },
  })

  try {
    const execution = await executeFlowRun(
      flow,
      {
        flowId: flow.id,
        profile: flow.defaultRunProfile,
        concurrency: undefined,
      },
      {
        browserMode: "headful",
        allowHeadfulFallback: false,
        resolvedMode: "graph",
        runtimeConfigOverride: runtimeConfig,
      }
    )

    const persistedExports = await persistExportOutputsForRun({
      flow,
      runId: run.id,
      exportedOutputs: execution.exportedOutputs,
    })
    await rebuildExportWorkbooksWithDiff(persistedExports)
    await persistRunArtifacts(run.id, execution.outputFiles, execution.exportedOutputs, persistedExports)
    cleanupExportFiles({
      exportedOutputs: execution.exportedOutputs,
      persistedMetadata: persistedExports,
      emailEvents: execution.emailEvents,
    })

    const updated = await prisma.scrapingRun.update({
      where: { id: run.id },
      data: {
        status: "succeeded",
        extractionResult: execution.extractionResult as Prisma.InputJsonValue,
        finishedAt: new Date(),
      },
    })

    return {
      runId: updated.id,
      status: updated.status,
      resolvedMode: "graph" as const,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown debug execution failure"
    const updated = await prisma.scrapingRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        errorMessage: message,
        finishedAt: new Date(),
      },
    })

    throw Object.assign(new Error(message), {
      runId: updated.id,
      resolvedMode: "graph" as const,
    })
  }
}

export async function processNextScrapingTaskService(workerId: string) {
  const pendingTask = await prisma.scrapingExecutionTask.findFirst({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
  })

  if (!pendingTask) {
    return false
  }

  const leaseResult = await prisma.scrapingExecutionTask.updateMany({
    where: { id: pendingTask.id, status: "pending" },
    data: {
      status: "running",
      workerId,
      attempts: pendingTask.attempts + 1,
      leasedUntil: new Date(Date.now() + 30_000),
    },
  })

  if (leaseResult.count === 0) {
    return true
  }

  const run = await prisma.scrapingRun.findUnique({ where: { id: pendingTask.runId } })
  if (!run) {
    return true
  }

  await prisma.scrapingRun.update({
    where: { id: run.id },
    data: {
      status: "running",
      assignedWorker: workerId,
      attemptCount: pendingTask.attempts + 1,
      startedAt: run.startedAt ?? new Date(),
    },
  })

  try {
    const flow = await prisma.flow.findUnique({ where: { id: run.flowId ?? undefined } })
    if (!flow?.config) {
      throw new Error("El flujo asociado no existe o no tiene configuracion.")
    }

    const payload = toJsonRecord(pendingTask.payload)
    const resolvedMode = (payload.resolvedMode as ExecutionMode | undefined) ?? "graph"
    const runtimeConfigOverride = toJsonRecord(payload.runtimeConfig)
    const execution = await executeFlowRun(
      flow,
      payload,
      {
        browserMode: "headless",
        allowHeadfulFallback: false,
        resolvedMode,
        runtimeConfigOverride: Object.keys(runtimeConfigOverride).length > 0 ? runtimeConfigOverride : undefined,
      }
    )

    const persistedExports = await persistExportOutputsForRun({
      flow,
      runId: run.id,
      exportedOutputs: execution.exportedOutputs,
    })
    await rebuildExportWorkbooksWithDiff(persistedExports)
    await persistRunArtifacts(run.id, execution.outputFiles, execution.exportedOutputs, persistedExports)
    cleanupExportFiles({
      exportedOutputs: execution.exportedOutputs,
      persistedMetadata: persistedExports,
      emailEvents: execution.emailEvents,
    })

    await prisma.scrapingExecutionTask.update({
      where: { id: pendingTask.id },
      data: {
        status: "succeeded",
        leasedUntil: null,
      },
    })

    await prisma.scrapingRun.update({
      where: { id: run.id },
      data: {
        status: "succeeded",
        extractionResult: execution.extractionResult as Prisma.InputJsonValue,
        finishedAt: new Date(),
        errorMessage: null,
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown execution failure"

    await prisma.scrapingExecutionTask.update({
      where: { id: pendingTask.id },
      data: {
        status: "failed",
        leasedUntil: null,
      },
    })

    await prisma.scrapingRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        errorMessage: message,
        finishedAt: new Date(),
      },
    })
  }

  return true
}

export async function listScrapingRunsService() {
  const runs = await prisma.scrapingRun.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
  })

  return runs.map(toRunDto)
}

export async function getScrapingRunDetailService(id: string) {
  const run = await prisma.scrapingRun.findUnique({
    where: { id },
    include: {
      artifacts: {
        orderBy: { createdAt: "desc" },
      },
      flow: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  })

  if (!run) {
    return null
  }

  return {
    ...toRunDto(run),
    flowName: run.flow?.name ?? null,
    artifacts: run.artifacts.map(toArtifactDto),
  }
}

export async function listScrapingRunsByFlowService(flowId: string) {
  const runs = await prisma.scrapingRun.findMany({
    where: { flowId },
    orderBy: { createdAt: "desc" },
    take: 100,
  })

  return runs.map(toRunDto)
}

export async function deleteRunService(runId: string) {
  const run = await prisma.scrapingRun.findUnique({
    where: { id: runId },
    include: { artifacts: { select: { location: true } } },
  })

  if (!run) {
    throw new Error("Run not found")
  }

  for (const artifact of run.artifacts) {
    if (artifact.location && existsSync(artifact.location)) {
      unlinkSync(artifact.location)
    }
  }

  await prisma.scrapingRun.delete({ where: { id: runId } })
}

export async function getRunArtifactForDownloadService(runId: string, artifactId: string) {
  const artifact = await prisma.scrapingArtifact.findFirst({
    where: {
      id: artifactId,
      runId,
    },
  })

  if (!artifact) {
    return null
  }

  const payload = await buildDownloadPayloadForArtifact(artifact.id)
  if (!payload) {
    return null
  }

  if (!artifact.data || typeof artifact.data !== "object" || Array.isArray(artifact.data)) {
    return {
      id: artifact.id,
      contentType: payload.contentType,
      filename: payload.filename,
      bytes: payload.bytes,
    }
  }

  return {
    id: artifact.id,
    contentType: payload.contentType,
    filename: payload.filename,
    bytes: payload.bytes,
  }
}

export async function retryRunEmailDeliveryService(runId: string, eventId: string) {
  const run = await prisma.scrapingRun.findUnique({
    where: { id: runId },
    include: {
      flow: true,
    },
  })

  if (!run) {
    throw new Error("El run no existe.")
  }

  const flow = run.flow
  if (!flow) {
    throw new Error("El flow asociado al run no existe.")
  }

  const events = getRunEmailEvents(run.extractionResult)
  const event = events.find((item) => item.eventId === eventId)

  if (!event) {
    throw new Error("No se encontro el historial del email solicitado.")
  }

  const totalAttempts = Math.max(1, (event.retryAttempts ?? 0) + 1)
  const manualAttempts: WorkflowEmailAttempt[] = []
  let delivered = false
  let lastError: Error | null = null

  for (let attemptNumber = 1; attemptNumber <= totalAttempts; attemptNumber += 1) {
    const startedAt = new Date().toISOString()

    try {
      await sendResolvedWorkflowEmail({
        to: event.resolved.to,
        cc: event.resolved.cc,
        bcc: event.resolved.bcc,
        subject: event.resolved.subject,
        text: event.resolved.text,
        html: event.resolved.html,
        attachments: event.resolved.attachmentPaths.map((filePath) => ({
          filename: filePath.split(/[\\/]/).at(-1) ?? filePath,
          path: resolve(filePath),
        })),
      })

      manualAttempts.push({
        attemptNumber,
        phase: "manual",
        status: "succeeded",
        startedAt,
        endedAt: new Date().toISOString(),
      })
      delivered = true
      break
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      lastError = error instanceof Error ? error : new Error(message)
      manualAttempts.push({
        attemptNumber,
        phase: "manual",
        status: "failed",
        startedAt,
        endedAt: new Date().toISOString(),
        error: message,
      })
    }
  }

  const nextExtractionResult = appendManualEmailAttemptsToExtractionResult(
    run.extractionResult,
    eventId,
    manualAttempts,
    delivered ? "succeeded" : "failed"
  )

  await prisma.scrapingRun.update({
    where: { id: run.id },
    data: {
      extractionResult: nextExtractionResult as Prisma.InputJsonValue,
    },
  })

  if (!delivered) {
    throw new Error(lastError?.message ?? "No fue posible reenviar el correo.")
  }

  return {
    runId: run.id,
    eventId,
    attempts: manualAttempts.length,
    status: "succeeded" as const,
  }
}
