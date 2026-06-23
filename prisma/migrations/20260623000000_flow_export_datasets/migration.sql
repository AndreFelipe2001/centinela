-- AlterTable
ALTER TABLE "scraping_artifacts" ADD COLUMN "dataset_version_id" TEXT;

-- CreateTable
CREATE TABLE "flow_export_datasets" (
    "id" TEXT NOT NULL,
    "flow_id" UUID NOT NULL,
    "data_variable" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "latest_version_number" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_export_datasets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flow_export_dataset_versions" (
    "id" TEXT NOT NULL,
    "dataset_id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "filename" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "compare_by" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "diff_enabled" BOOLEAN NOT NULL DEFAULT false,
    "status_column" TEXT,
    "highlight_updated_cells" BOOLEAN NOT NULL DEFAULT false,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "previous_version_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_export_dataset_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flow_export_rows" (
    "id" TEXT NOT NULL,
    "dataset_version_id" TEXT NOT NULL,
    "row_index" INTEGER NOT NULL,
    "row_key" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "changed_fields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_export_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "flow_export_datasets_flow_id_data_variable_format_key" ON "flow_export_datasets"("flow_id", "data_variable", "format");

-- CreateIndex
CREATE INDEX "flow_export_datasets_flow_id_created_at_idx" ON "flow_export_datasets"("flow_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "flow_export_dataset_versions_dataset_id_version_number_key" ON "flow_export_dataset_versions"("dataset_id", "version_number");

-- CreateIndex
CREATE INDEX "flow_export_dataset_versions_run_id_created_at_idx" ON "flow_export_dataset_versions"("run_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "flow_export_rows_dataset_version_id_row_index_key" ON "flow_export_rows"("dataset_version_id", "row_index");

-- CreateIndex
CREATE INDEX "flow_export_rows_dataset_version_id_row_key_idx" ON "flow_export_rows"("dataset_version_id", "row_key");

-- CreateIndex
CREATE INDEX "scraping_artifacts_dataset_version_id_idx" ON "scraping_artifacts"("dataset_version_id");

-- AddForeignKey
ALTER TABLE "scraping_artifacts" ADD CONSTRAINT "scraping_artifacts_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "flow_export_dataset_versions"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_export_datasets" ADD CONSTRAINT "flow_export_datasets_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_export_dataset_versions" ADD CONSTRAINT "flow_export_dataset_versions_dataset_id_fkey" FOREIGN KEY ("dataset_id") REFERENCES "flow_export_datasets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_export_dataset_versions" ADD CONSTRAINT "flow_export_dataset_versions_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "scraping_runs"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_export_dataset_versions" ADD CONSTRAINT "flow_export_dataset_versions_previous_version_id_fkey" FOREIGN KEY ("previous_version_id") REFERENCES "flow_export_dataset_versions"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_export_rows" ADD CONSTRAINT "flow_export_rows_dataset_version_id_fkey" FOREIGN KEY ("dataset_version_id") REFERENCES "flow_export_dataset_versions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
