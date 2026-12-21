-- Rollback for 20261221220000_video_studio: removes the studio projects and variants (their videos stay in MediaAsset). Owner approval only.
DROP TABLE IF EXISTS "VideoVariant";
DROP TABLE IF EXISTS "VideoProject";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261221220000_video_studio';
