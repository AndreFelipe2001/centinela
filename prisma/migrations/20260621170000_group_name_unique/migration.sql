-- Add unique constraint on group name to prevent duplicates
CREATE UNIQUE INDEX IF NOT EXISTS "groups_name_key" ON "groups"("name");
