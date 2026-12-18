-- Rollback for 20261218150000_superclerk_backend. PostgreSQL cannot drop one enum value:
-- first move or delete accounts with backend = superclerk, then recreate the type without it.
-- Deploy the previous app version first.
DELETE FROM _prisma_migrations WHERE migration_name = '20261218150000_superclerk_backend';
