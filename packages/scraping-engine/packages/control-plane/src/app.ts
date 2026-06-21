import Fastify from "fastify";

import {
  jobDefinitionSchema,
  scheduleDefinitionSchema,
  sourceDefinitionSchema
} from "../../shared/src/contracts.js";
import type { PlatformContext } from "../../shared/src/platform.js";
import { createId } from "../../shared/src/platform.js";
import { DispatcherService } from "./services/dispatcher.js";
import { SchedulerService, computeNextRunAt } from "./services/scheduler.js";

export function createControlPlaneApp(context: PlatformContext) {
  const app = Fastify({ logger: false });
  const scheduler = new SchedulerService(context);
  const dispatcher = new DispatcherService(context);
  const stopDispatcher = dispatcher.start();

  app.addHook("onClose", async () => {
    stopDispatcher();
  });

  app.get("/health", async () => ({ ok: true }));

  app.post("/sources", async (request) => {
    const source = sourceDefinitionSchema.parse({
      id: createId("source"),
      ...((request.body ?? {}) as Record<string, unknown>)
    });
    return context.sources.create(source);
  });

  app.get("/sources", async () => context.sources.list());

  app.post("/jobs", async (request) => {
    const job = jobDefinitionSchema.parse({
      id: createId("job"),
      ...((request.body ?? {}) as Record<string, unknown>)
    });
    return context.jobs.create(job);
  });

  app.get("/jobs", async () => context.jobs.list());

  app.post("/schedules", async (request) => {
    const parsed = scheduleDefinitionSchema.parse({
      id: createId("schedule"),
      ...((request.body ?? {}) as Record<string, unknown>)
    });
    parsed.nextRunAt = computeNextRunAt(parsed, new Date());
    return context.schedules.create(parsed);
  });

  app.get("/schedules", async () => context.schedules.list());

  app.post("/runs/manual", async (request, reply) => {
    const body = (request.body ?? {}) as { jobId?: string; inputPayload?: Record<string, unknown> };
    if (!body.jobId) {
      return reply.status(400).send({ error: "jobId is required" });
    }

    const launched = await dispatcher.launchManualRun(body.jobId, body.inputPayload ?? {});
    return reply.status(202).send(launched);
  });

  app.post("/scheduler/tick", async () => {
    await scheduler.initializeSchedules();
    return {
      enqueued: await scheduler.tick(new Date())
    };
  });

  app.get("/runs", async () => context.runs.list());
  app.get("/tasks", async () => context.tasks.list());
  app.get("/artifacts", async () => context.artifacts.list());

  return { app, scheduler, dispatcher };
}
