import type { JobDefinition, RunRequest, SourceDefinition, TaskRecord } from "../../../shared/src/contracts.js";
import type { PlatformContext } from "../../../shared/src/platform.js";
import { createId, nowIso } from "../../../shared/src/platform.js";

export class DispatcherService {
  constructor(private readonly context: PlatformContext) {}

  start(): () => void {
    return this.context.broker.subscribe("runRequested", async (message: RunRequest) => {
      await this.handleRunRequested(message);
    });
  }

  async handleRunRequested(message: RunRequest): Promise<void> {
    const job = await this.context.jobs.get(message.jobId);
    if (!job) {
      return;
    }

    const source = await this.context.sources.get(job.sourceId);
    if (!source) {
      return;
    }

    const runId = createId("run");
    const createdAt = nowIso();

    await this.context.runs.create({
      id: runId,
      jobId: job.id,
      sourceId: source.id,
      status: "pending",
      triggerReason: message.triggerReason,
      attemptCount: 0,
      artifactIds: [],
      inputPayload: message.inputPayload,
      createdAt,
      updatedAt: createdAt
    });

    const task = this.createTask(job, source, runId, message, createdAt);
    await this.context.tasks.create(task);
    await this.context.broker.publish("taskReady", { taskId: task.id });
  }

  async launchManualRun(jobId: string, inputPayload: Record<string, unknown>): Promise<RunRequest> {
    const job = await this.context.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job ${jobId} not found`);
    }

    const request: RunRequest = {
      id: createId("runreq"),
      jobId,
      triggerReason: "manual",
      priority: job.priority,
      inputPayload,
      correlationId: createId("corr"),
      createdAt: nowIso()
    };

    await this.context.broker.publish("runRequested", request);
    return request;
  }

  private createTask(
    job: JobDefinition,
    source: SourceDefinition,
    runId: string,
    message: RunRequest,
    createdAt: string
  ): TaskRecord {
    return {
      id: createId("task"),
      runId,
      jobId: job.id,
      status: "pending",
      type: job.executionMode,
      priority: message.priority,
      attempts: 0,
      maxAttempts: job.retryPolicy.maxAttempts,
      payload: {
        source,
        job,
        input: message.inputPayload,
        workflow: job.workflow
      },
      createdAt,
      updatedAt: createdAt
    };
  }
}
