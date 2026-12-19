-- Rollback for 20261219020000_video_render. Removes the table and every video record in it (the
-- clips and joined videos stay in MediaAsset). Run only with the owner's approval.
DROP TABLE IF EXISTS "VideoRender";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261219020000_video_render';
