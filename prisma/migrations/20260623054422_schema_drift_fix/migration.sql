-- AlterTable
ALTER TABLE "flows" ADD COLUMN     "default_concurrency" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "default_run_profile" TEXT NOT NULL DEFAULT 'balanced';

-- AlterTable
ALTER TABLE "scraping_runs" ADD COLUMN     "browser_mode" TEXT NOT NULL DEFAULT 'headless',
ADD COLUMN     "execution_kind" TEXT NOT NULL DEFAULT 'real',
ADD COLUMN     "finished_at" TIMESTAMPTZ(6),
ADD COLUMN     "requested_mode" TEXT NOT NULL DEFAULT 'auto',
ADD COLUMN     "resolved_mode" TEXT NOT NULL DEFAULT 'graph',
ADD COLUMN     "started_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "last_run_at" TIMESTAMPTZ(6),
ADD COLUMN     "next_run_at" TIMESTAMPTZ(6),
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "template_url" TEXT,
    "param" TEXT,
    "values" TEXT[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_ResourceToGroup" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL,

    CONSTRAINT "_ResourceToGroup_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "system_settings_key_key" ON "system_settings"("key");

-- CreateIndex
CREATE INDEX "_ResourceToGroup_B_index" ON "_ResourceToGroup"("B");

-- CreateIndex
CREATE INDEX "scraping_runs_flow_id_created_at_idx" ON "scraping_runs"("flow_id", "created_at");

-- AddForeignKey
ALTER TABLE "_ResourceToGroup" ADD CONSTRAINT "_ResourceToGroup_A_fkey" FOREIGN KEY ("A") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ResourceToGroup" ADD CONSTRAINT "_ResourceToGroup_B_fkey" FOREIGN KEY ("B") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;
