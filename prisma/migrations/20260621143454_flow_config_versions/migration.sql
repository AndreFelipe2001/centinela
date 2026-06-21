-- CreateTable
CREATE TABLE "flow_config_versions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "flow_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "config" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_user_id" UUID,

    CONSTRAINT "flow_config_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "flow_config_versions_flow_id_version_number_key" ON "flow_config_versions"("flow_id", "version_number");

-- AddForeignKey
ALTER TABLE "flow_config_versions" ADD CONSTRAINT "flow_config_versions_flow_id_fkey" FOREIGN KEY ("flow_id") REFERENCES "flows"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "flow_config_versions" ADD CONSTRAINT "flow_config_versions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
