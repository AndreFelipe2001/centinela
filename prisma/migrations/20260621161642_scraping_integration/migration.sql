-- CreateTable
CREATE TABLE "scraping_sources" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "base_url" TEXT NOT NULL DEFAULT '',
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_jobs" (
    "id" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "flow_id" UUID,
    "name" TEXT NOT NULL,
    "execution_mode" TEXT NOT NULL,
    "trigger_type" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_schedules" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "cron" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "jitter_ms" INTEGER NOT NULL DEFAULT 0,
    "next_run_at" TIMESTAMPTZ(6),
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_runs" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "flow_id" UUID,
    "status" TEXT NOT NULL,
    "trigger_reason" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 50,
    "assigned_worker" TEXT,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "input_payload" JSONB NOT NULL,
    "extraction_result" JSONB,
    "error_message" TEXT,
    "data" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_execution_tasks" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 50,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 1,
    "leased_until" TIMESTAMPTZ(6),
    "worker_id" TEXT,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_execution_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_artifacts" (
    "id" TEXT NOT NULL,
    "run_id" TEXT,
    "kind" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "content_type" TEXT NOT NULL DEFAULT 'text/plain',
    "content" TEXT NOT NULL DEFAULT '',
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scraping_dedupe_keys" (
    "dedupe_key" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scraping_dedupe_keys_pkey" PRIMARY KEY ("dedupe_key")
);

-- CreateIndex
CREATE INDEX "scraping_jobs_flow_id_idx" ON "scraping_jobs"("flow_id");

-- CreateIndex
CREATE INDEX "scraping_schedules_enabled_next_run_at_idx" ON "scraping_schedules"("enabled", "next_run_at");

-- CreateIndex
CREATE INDEX "scraping_runs_status_created_at_idx" ON "scraping_runs"("status", "created_at");

-- CreateIndex
CREATE INDEX "scraping_execution_tasks_status_created_at_idx" ON "scraping_execution_tasks"("status", "created_at");

-- CreateIndex
CREATE INDEX "scraping_artifacts_run_id_created_at_idx" ON "scraping_artifacts"("run_id", "created_at");

-- AddForeignKey
ALTER TABLE "scraping_jobs" ADD CONSTRAINT "scraping_jobs_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "scraping_sources"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_jobs" ADD CONSTRAINT "scraping_jobs_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_schedules" ADD CONSTRAINT "scraping_schedules_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "scraping_jobs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_runs" ADD CONSTRAINT "scraping_runs_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "scraping_jobs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_runs" ADD CONSTRAINT "scraping_runs_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_execution_tasks" ADD CONSTRAINT "scraping_execution_tasks_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "scraping_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_execution_tasks" ADD CONSTRAINT "scraping_execution_tasks_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "scraping_jobs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "scraping_artifacts" ADD CONSTRAINT "scraping_artifacts_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "scraping_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
