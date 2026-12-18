-- Rollback for 20261218120000_content_brain. Deploy the previous app version first.
-- Research runs and content ideas are lost; posts already created from ideas stay.
DROP TABLE IF EXISTS "ContentIdea";
DROP TABLE IF EXISTS "ResearchRun";
DELETE FROM _prisma_migrations WHERE migration_name = '20261218120000_content_brain';
