-- Rollback for 20261218190000_brightbean_connection. Deletes stored BrightBean connections (encrypted tokens).
-- Accounts imported through BrightBean (SocialAccount.backend = 'brightbean') must be removed first;
-- PostgreSQL cannot drop an enum value, so 'brightbean' stays in "AdapterBackend" (harmless when unused).
DROP TABLE IF EXISTS "BrightBeanConnection";
DELETE FROM "_prisma_migrations" WHERE migration_name = '20261218190000_brightbean_connection';
