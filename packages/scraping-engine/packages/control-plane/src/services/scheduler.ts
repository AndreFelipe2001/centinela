import cronParser from "cron-parser";

import type { PlatformContext } from "../../../shared/src/platform.js";
import { createId, nowIso } from "../../../shared/src/platform.js";
import type { RunRequest, ScheduleDefinition } from "../../../shared/src/contracts.js";

function isBlackout(schedule: ScheduleDefinition, date: Date): boolean {
  const hour = date.getUTCHours();
  return schedule.blackoutWindows.some((window: { startHourUtc: number; endHourUtc: number }) => {
    if (window.startHourUtc <= window.endHourUtc) {
      return hour >= window.startHourUtc && hour < window.endHourUtc;
    }
    return hour >= window.startHourUtc || hour < window.endHourUtc;
  });
}

export function computeNextRunAt(schedule: ScheduleDefinition, now: Date): string {
  const interval = cronParser.parse(schedule.cron, {
    currentDate: now,
    tz: schedule.timezone
  });
  const next = interval.next().toDate();
  const jitterMs = schedule.jitterMs > 0 ? Math.floor(schedule.jitterMs / 2) : 0;
  return new Date(next.getTime() + jitterMs).toISOString();
}

export class SchedulerService {
  constructor(private readonly context: PlatformContext) {}

  async initializeSchedules(now = new Date()): Promise<void> {
    const schedules = await this.context.schedules.list();
    for (const schedule of schedules) {
      if (!schedule.nextRunAt) {
        schedule.nextRunAt = computeNextRunAt(schedule, now);
        await this.context.schedules.update(schedule);
      }
    }
  }

  async tick(now = new Date()): Promise<RunRequest[]> {
    const schedules = await this.context.schedules.list();
    const created: RunRequest[] = [];

    for (const schedule of schedules) {
      if (!schedule.enabled || !schedule.nextRunAt) {
        continue;
      }
      if (isBlackout(schedule, now)) {
        schedule.nextRunAt = computeNextRunAt(schedule, now);
        await this.context.schedules.update(schedule);
        continue;
      }
      if (new Date(schedule.nextRunAt) > now) {
        continue;
      }

      const job = await this.context.jobs.get(schedule.jobId);
      if (!job) {
        continue;
      }

      const message: RunRequest = {
        id: createId("runreq"),
        jobId: job.id,
        triggerReason: "schedule",
        priority: job.priority,
        inputPayload: {},
        correlationId: createId("corr"),
        createdAt: nowIso(now)
      };

      await this.context.broker.publish("runRequested", message);
      created.push(message);

      schedule.nextRunAt = computeNextRunAt(schedule, now);
      await this.context.schedules.update(schedule);
    }

    return created;
  }
}
