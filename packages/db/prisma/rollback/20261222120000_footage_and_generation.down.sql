-- Rollback for 20261222120000_footage_and_generation. Clips stay in MediaAsset. Owner approval only.
DROP TABLE IF EXISTS "VideoGeneration";
DROP TABLE IF EXISTS "FootageClip";
ALTER TABLE "CreativeJob" DROP COLUMN IF EXISTS "projectId", DROP COLUMN IF EXISTS "generationId";
ALTER TABLE "VideoProject" DROP COLUMN IF EXISTS "answers";
ALTER TABLE "VideoVariant" DROP COLUMN IF EXISTS "footage";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261222120000_footage_and_generation';
