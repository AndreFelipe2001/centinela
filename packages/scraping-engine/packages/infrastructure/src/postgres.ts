import { Pool } from "pg";

import type {
  ArtifactRepository,
  DedupeRepository,
  JobRepository,
  RunRepository,
  ScheduleRepository,
  SourceRepository,
  TaskRepository
} from "../../shared/src/platform.js";
import type {
  ArtifactReference,
  JobDefinition,
  RunRecord,
  ScheduleDefinition,
  SourceDefinition,
  TaskRecord
} from "../../shared/src/contracts.js";

type JsonRow<T> = { data: T };

class JsonRepository<T extends { id: string }> {
  constructor(protected readonly pool: Pool, protected readonly tableName: string) {}

  async create(entity: T): Promise<T> {
    await this.pool.query(`insert into ${this.tableName} (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data`, [
      entity.id,
      entity
    ]);
    return entity;
  }

  async get(id: string): Promise<T | undefined> {
    const result = await this.pool.query<JsonRow<T>>(`select data from ${this.tableName} where id = $1`, [id]);
    return result.rows[0]?.data;
  }

  async list(): Promise<T[]> {
    const result = await this.pool.query<JsonRow<T>>(`select data from ${this.tableName} order by id asc`);
    return result.rows.map((row: JsonRow<T>) => row.data);
  }

  async update(entity: T): Promise<T> {
    return this.create(entity);
  }
}

export class PostgresSourceRepository extends JsonRepository<SourceDefinition> implements SourceRepository {}
export class PostgresJobRepository extends JsonRepository<JobDefinition> implements JobRepository {}
export class PostgresScheduleRepository extends JsonRepository<ScheduleDefinition> implements ScheduleRepository {}
export class PostgresRunRepository extends JsonRepository<RunRecord> implements RunRepository {}
export class PostgresTaskRepository extends JsonRepository<TaskRecord> implements TaskRepository {}

export class PostgresArtifactRepository implements ArtifactRepository {
  constructor(private readonly pool: Pool) {}

  async create(artifact: ArtifactReference & { content?: string; contentType?: string }): Promise<ArtifactReference> {
    await this.pool.query(
      `insert into artifacts (id, kind, location, created_at, content_type, data)
       values ($1, $2, $3, $4, $5, $6)
       on conflict (id) do update
       set kind = excluded.kind,
           location = excluded.location,
           created_at = excluded.created_at,
           content_type = excluded.content_type,
           data = excluded.data`,
      [artifact.id, artifact.kind, artifact.location, artifact.createdAt, artifact.contentType ?? "text/plain", artifact]
    );
    return artifact;
  }

  async list(): Promise<Array<ArtifactReference & { content?: string; contentType?: string }>> {
    const result = await this.pool.query<JsonRow<ArtifactReference & { content?: string; contentType?: string }>>(
      "select data from artifacts order by created_at asc"
    );
    return result.rows.map((row: JsonRow<ArtifactReference & { content?: string; contentType?: string }>) => row.data);
  }
}

export class PostgresDedupeRepository implements DedupeRepository {
  constructor(private readonly pool: Pool) {}

  async has(key: string): Promise<boolean> {
    const result = await this.pool.query<{ exists: boolean }>("select exists(select 1 from dedupe_keys where dedupe_key = $1)", [key]);
    return result.rows[0]?.exists ?? false;
  }

  async mark(key: string, runId: string): Promise<void> {
    await this.pool.query(
      "insert into dedupe_keys (dedupe_key, run_id) values ($1, $2) on conflict (dedupe_key) do nothing",
      [key, runId]
    );
  }
}

export function createPostgresPool(connectionString: string): Pool {
  return new Pool({ connectionString });
}
