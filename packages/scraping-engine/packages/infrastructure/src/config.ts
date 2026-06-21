export interface PlatformConfig {
  mode: "memory" | "postgres";
  executionMode: "simulated" | "real";
  databaseUrl: string;
  rabbitmqUrl: string;
  s3Endpoint?: string;
  s3AccessKey?: string;
  s3SecretKey?: string;
  s3Region: string;
  artifactBucket: string;
}

export function readPlatformConfig(): PlatformConfig {
  return {
    mode: process.env.PLATFORM_MODE === "postgres" ? "postgres" : "memory",
    executionMode: process.env.EXECUTION_MODE === "real" ? "real" : "simulated",
    databaseUrl: process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/scraping",
    rabbitmqUrl: process.env.RABBITMQ_URL ?? "amqp://guest:guest@localhost:5672",
    s3Endpoint: process.env.S3_ENDPOINT,
    s3AccessKey: process.env.S3_ACCESS_KEY,
    s3SecretKey: process.env.S3_SECRET_KEY,
    s3Region: process.env.S3_REGION ?? "us-east-1",
    artifactBucket: process.env.ARTIFACT_BUCKET ?? "local-artifacts"
  };
}
