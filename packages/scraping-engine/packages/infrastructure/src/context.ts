import { createInMemoryPlatformContext } from "../../control-plane/src/store/in-memory.js";
import type { PlatformContext } from "../../shared/src/platform.js";
import { createPostgresPool, PostgresArtifactRepository, PostgresDedupeRepository, PostgresJobRepository, PostgresRunRepository, PostgresScheduleRepository, PostgresSourceRepository, PostgresTaskRepository } from "./postgres.js";
import { RabbitMqMessageBroker } from "./rabbitmq.js";
import { createS3Client, S3ArtifactRepository } from "./s3.js";
import type { PlatformConfig } from "./config.js";

export async function createPlatformContextFromConfig(config: PlatformConfig): Promise<PlatformContext> {
  if (config.mode === "memory") {
    return createInMemoryPlatformContext();
  }

  const pool = createPostgresPool(config.databaseUrl);
  const broker = await RabbitMqMessageBroker.connect(config.rabbitmqUrl);
  const metadataArtifacts = new PostgresArtifactRepository(pool);
  const s3Client = createS3Client({
    endpoint: config.s3Endpoint,
    region: config.s3Region,
    accessKeyId: config.s3AccessKey,
    secretAccessKey: config.s3SecretKey
  });

  return {
    broker,
    sources: new PostgresSourceRepository(pool, "sources"),
    jobs: new PostgresJobRepository(pool, "jobs"),
    schedules: new PostgresScheduleRepository(pool, "schedules"),
    runs: new PostgresRunRepository(pool, "runs"),
    tasks: new PostgresTaskRepository(pool, "tasks"),
    artifacts: new S3ArtifactRepository(s3Client, config.artifactBucket, metadataArtifacts),
    dedupe: new PostgresDedupeRepository(pool)
  };
}
