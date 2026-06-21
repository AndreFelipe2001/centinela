import { z } from "zod";

export const taskTypeSchema = z.enum([
  "fetch_http",
  "crawl_site",
  "extract_page",
  "browser_flow",
  "download_asset",
  "post_process"
]);

export const runStatusSchema = z.enum([
  "pending",
  "leased",
  "running",
  "succeeded",
  "failed",
  "cancelled",
  "timed_out"
]);

export const proxyPolicySchema = z.object({
  providerGroup: z.string().default("default"),
  geography: z.string().optional(),
  stickiness: z.enum(["none", "session", "job"]).default("none"),
  rotationStrategy: z.enum(["round_robin", "sticky", "health_weighted"]).default("health_weighted"),
  anonymity: z.enum(["standard", "high"]).default("standard"),
  fallbackOrder: z.array(z.string()).default([])
});

export const sourceDefinitionSchema = z.object({
  id: z.string(),
  type: z.enum(["http", "browser", "hybrid"]),
  name: z.string(),
  baseUrl: z.string().url().optional(),
  authMode: z.enum(["none", "cookie", "basic", "token"]).default("none"),
  extractionProfile: z.string().default("default"),
  proxyPolicy: proxyPolicySchema,
  constraints: z.record(z.string(), z.unknown()).default({})
});

export const retryPolicySchema = z.object({
  maxAttempts: z.number().int().min(1).default(3),
  baseDelayMs: z.number().int().min(0).default(1000)
});

export const concurrencyPolicySchema = z.object({
  maxGlobal: z.number().int().min(1).default(10),
  maxPerDomain: z.number().int().min(1).default(2),
  maxPerWorker: z.number().int().min(1).default(1)
});

export const jobDefinitionSchema = z.object({
  id: z.string(),
  sourceId: z.string(),
  name: z.string(),
  triggerType: z.enum(["manual", "scheduled", "event"]),
  executionMode: taskTypeSchema,
  inputSchema: z.record(z.string(), z.unknown()).default({}),
  outputSchema: z.record(z.string(), z.unknown()).default({}),
  retryPolicy: retryPolicySchema,
  timeoutMs: z.number().int().min(1000).default(60000),
  concurrencyPolicy: concurrencyPolicySchema,
  priority: z.number().int().min(0).max(100).default(50),
  workflow: z
    .object({
      steps: z.array(
        z.object({
          id: z.string(),
          type: z.enum(["navigate", "click", "wait", "extract", "download", "upload", "submit_form", "http_call"]),
          config: z.record(z.string(), z.unknown()).default({})
        })
      )
    })
    .optional()
});

export const scheduleDefinitionSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  cron: z.string(),
  timezone: z.string(),
  jitterMs: z.number().int().min(0).default(0),
  enabled: z.boolean().default(true),
  blackoutWindows: z
    .array(
      z.object({
        startHourUtc: z.number().int().min(0).max(23),
        endHourUtc: z.number().int().min(0).max(23)
      })
    )
    .default([]),
  nextRunAt: z.string().datetime().optional()
});

export const runRequestSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  triggerReason: z.enum(["manual", "schedule", "retry"]),
  priority: z.number().int().min(0).max(100),
  inputPayload: z.record(z.string(), z.unknown()).default({}),
  correlationId: z.string(),
  createdAt: z.string().datetime()
});

export const artifactReferenceSchema = z.object({
  id: z.string(),
  kind: z.enum(["html", "screenshot", "download", "json", "log"]),
  location: z.string(),
  createdAt: z.string().datetime()
});

export const extractionResultSchema = z.object({
  normalizedPayload: z.record(z.string(), z.unknown()),
  validationStatus: z.enum(["valid", "invalid"]),
  dedupeKeys: z.array(z.string()).default([]),
  rawArtifactIds: z.array(z.string()).default([])
});

export const runRecordSchema = z.object({
  id: z.string(),
  jobId: z.string(),
  sourceId: z.string(),
  status: runStatusSchema,
  triggerReason: z.enum(["manual", "schedule", "retry"]),
  assignedWorker: z.string().optional(),
  attemptCount: z.number().int().min(0).default(0),
  artifactIds: z.array(z.string()).default([]),
  inputPayload: z.record(z.string(), z.unknown()).default({}),
  extractionResult: extractionResultSchema.optional(),
  errorMessage: z.string().optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export const taskRecordSchema = z.object({
  id: z.string(),
  runId: z.string(),
  jobId: z.string(),
  status: runStatusSchema,
  type: taskTypeSchema,
  priority: z.number().int().min(0).max(100),
  attempts: z.number().int().min(0).default(0),
  maxAttempts: z.number().int().min(1),
  leasedUntil: z.string().datetime().optional(),
  workerId: z.string().optional(),
  payload: z.record(z.string(), z.unknown()).default({}),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export const taskLeaseSchema = z.object({
  taskId: z.string(),
  workerId: z.string(),
  leasedUntil: z.string().datetime(),
  heartbeatAt: z.string().datetime(),
  cancellationToken: z.string()
});

export type TaskType = z.infer<typeof taskTypeSchema>;
export type RunStatus = z.infer<typeof runStatusSchema>;
export type ProxyPolicy = z.infer<typeof proxyPolicySchema>;
export type SourceDefinition = z.infer<typeof sourceDefinitionSchema>;
export type JobDefinition = z.infer<typeof jobDefinitionSchema>;
export type ScheduleDefinition = z.infer<typeof scheduleDefinitionSchema>;
export type RunRequest = z.infer<typeof runRequestSchema>;
export type ArtifactReference = z.infer<typeof artifactReferenceSchema>;
export type ExtractionResult = z.infer<typeof extractionResultSchema>;
export type RunRecord = z.infer<typeof runRecordSchema>;
export type TaskRecord = z.infer<typeof taskRecordSchema>;
export type TaskLease = z.infer<typeof taskLeaseSchema>;
