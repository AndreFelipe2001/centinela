import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";

import type {
  ArtifactReference,
  JobDefinition,
  RunRecord,
  RunRequest,
  ScheduleDefinition,
  SourceDefinition,
  TaskRecord
} from "./contracts.js";

export interface BrokerMessageMap {
  runRequested: RunRequest;
  taskReady: { taskId: string };
}

export interface MessageBroker {
  publish<T extends keyof BrokerMessageMap>(topic: T, message: BrokerMessageMap[T]): Promise<void>;
  subscribe<T extends keyof BrokerMessageMap>(
    topic: T,
    handler: (message: BrokerMessageMap[T]) => Promise<void> | void
  ): () => void;
}

export class InMemoryMessageBroker implements MessageBroker {
  private readonly emitter = new EventEmitter();

  async publish<T extends keyof BrokerMessageMap>(topic: T, message: BrokerMessageMap[T]): Promise<void> {
    this.emitter.emit(topic, message);
  }

  subscribe<T extends keyof BrokerMessageMap>(
    topic: T,
    handler: (message: BrokerMessageMap[T]) => Promise<void> | void
  ): () => void {
    const listener = (message: BrokerMessageMap[T]) => {
      void handler(message);
    };

    this.emitter.on(topic, listener);
    return () => this.emitter.off(topic, listener);
  }
}

export interface SourceRepository {
  create(source: SourceDefinition): Promise<SourceDefinition>;
  get(id: string): Promise<SourceDefinition | undefined>;
  list(): Promise<SourceDefinition[]>;
}

export interface JobRepository {
  create(job: JobDefinition): Promise<JobDefinition>;
  get(id: string): Promise<JobDefinition | undefined>;
  list(): Promise<JobDefinition[]>;
}

export interface ScheduleRepository {
  create(schedule: ScheduleDefinition): Promise<ScheduleDefinition>;
  list(): Promise<ScheduleDefinition[]>;
  update(schedule: ScheduleDefinition): Promise<ScheduleDefinition>;
}

export interface RunRepository {
  create(run: RunRecord): Promise<RunRecord>;
  get(id: string): Promise<RunRecord | undefined>;
  list(): Promise<RunRecord[]>;
  update(run: RunRecord): Promise<RunRecord>;
}

export interface TaskRepository {
  create(task: TaskRecord): Promise<TaskRecord>;
  get(id: string): Promise<TaskRecord | undefined>;
  list(): Promise<TaskRecord[]>;
  update(task: TaskRecord): Promise<TaskRecord>;
}

export interface ArtifactRepository {
  create(artifact: ArtifactReference & { content?: string; contentType?: string }): Promise<ArtifactReference>;
  list(): Promise<Array<ArtifactReference & { content?: string; contentType?: string }>>;
}

export interface DedupeRepository {
  has(key: string): Promise<boolean>;
  mark(key: string, runId: string): Promise<void>;
}

export interface PlatformContext {
  broker: MessageBroker;
  sources: SourceRepository;
  jobs: JobRepository;
  schedules: ScheduleRepository;
  runs: RunRepository;
  tasks: TaskRepository;
  artifacts: ArtifactRepository;
  dedupe: DedupeRepository;
}

export interface Closable {
  close(): Promise<void>;
}

export function nowIso(date = new Date()): string {
  return date.toISOString();
}

export function createId(prefix: string): string {
  return `${prefix}_${randomUUID()}`;
}
