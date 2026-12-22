-- Rollback for 20261222010000_viral_intelligence: removes references, workers and worker jobs. Owner approval only.
DROP TABLE IF EXISTS "CreativeJob";
DROP TABLE IF EXISTS "CreativeWorker";
DROP TABLE IF EXISTS "VideoReference";
ALTER TABLE "VideoVariant" DROP COLUMN IF EXISTS "storyboard", DROP COLUMN IF EXISTS "dryRun";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261222010000_viral_intelligence';
