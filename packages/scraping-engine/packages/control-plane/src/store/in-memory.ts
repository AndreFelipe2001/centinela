import type {
  ArtifactRepository,
  DedupeRepository,
  JobRepository,
  PlatformContext,
  RunRepository,
  ScheduleRepository,
  SourceRepository,
  TaskRepository
} from "../../../shared/src/platform.js";
import { InMemoryMessageBroker } from "../../../shared/src/platform.js";
import type {
  ArtifactReference,
  JobDefinition,
  RunRecord,
  ScheduleDefinition,
  SourceDefinition,
  TaskRecord
} from "../../../shared/src/contracts.js";

class InMemorySourceRepository implements SourceRepository {
  private readonly items = new Map<string, SourceDefinition>();
  async create(source: SourceDefinition): Promise<SourceDefinition> {
    this.items.set(source.id, source);
    return source;
  }
  async get(id: string): Promise<SourceDefinition | undefined> {
    return this.items.get(id);
  }
  async list(): Promise<SourceDefinition[]> {
    return [...this.items.values()];
  }
}

class InMemoryJobRepository implements JobRepository {
  private readonly items = new Map<string, JobDefinition>();
  async create(job: JobDefinition): Promise<JobDefinition> {
    this.items.set(job.id, job);
    return job;
  }
  async get(id: string): Promise<JobDefinition | undefined> {
    return this.items.get(id);
  }
  async list(): Promise<JobDefinition[]> {
    return [...this.items.values()];
  }
}

class InMemoryScheduleRepository implements ScheduleRepository {
  private readonly items = new Map<string, ScheduleDefinition>();
  async create(schedule: ScheduleDefinition): Promise<ScheduleDefinition> {
    this.items.set(schedule.id, schedule);
    return schedule;
  }
  async list(): Promise<ScheduleDefinition[]> {
    return [...this.items.values()];
  }
  async update(schedule: ScheduleDefinition): Promise<ScheduleDefinition> {
    this.items.set(schedule.id, schedule);
    return schedule;
  }
}

class InMemoryRunRepository implements RunRepository {
  private readonly items = new Map<string, RunRecord>();
  async create(run: RunRecord): Promise<RunRecord> {
    this.items.set(run.id, run);
    return run;
  }
  async get(id: string): Promise<RunRecord | undefined> {
    return this.items.get(id);
  }
  async list(): Promise<RunRecord[]> {
    return [...this.items.values()].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }
  async update(run: RunRecord): Promise<RunRecord> {
    this.items.set(run.id, run);
    return run;
  }
}

class InMemoryTaskRepository implements TaskRepository {
  private readonly items = new Map<string, TaskRecord>();
  async create(task: TaskRecord): Promise<TaskRecord> {
    this.items.set(task.id, task);
    return task;
  }
  async get(id: string): Promise<TaskRecord | undefined> {
    return this.items.get(id);
  }
  async list(): Promise<TaskRecord[]> {
    return [...this.items.values()].sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }
  async update(task: TaskRecord): Promise<TaskRecord> {
    this.items.set(task.id, task);
    return task;
  }
}

class InMemoryArtifactRepository implements ArtifactRepository {
  private readonly items = new Map<string, ArtifactReference & { content: string }>();
  async create(artifact: ArtifactReference & { content: string }): Promise<ArtifactReference> {
    this.items.set(artifact.id, artifact);
    return artifact;
  }
  async list(): Promise<Array<ArtifactReference & { content: string }>> {
    return [...this.items.values()];
  }
}

class InMemoryDedupeRepository implements DedupeRepository {
  private readonly items = new Map<string, string>();
  async has(key: string): Promise<boolean> {
    return this.items.has(key);
  }
  async mark(key: string, runId: string): Promise<void> {
    this.items.set(key, runId);
  }
}

export function createInMemoryPlatformContext(): PlatformContext {
  return {
    broker: new InMemoryMessageBroker(),
    sources: new InMemorySourceRepository(),
    jobs: new InMemoryJobRepository(),
    schedules: new InMemoryScheduleRepository(),
    runs: new InMemoryRunRepository(),
    tasks: new InMemoryTaskRepository(),
    artifacts: new InMemoryArtifactRepository(),
    dedupe: new InMemoryDedupeRepository()
  };
}
