-- Rollback of 20261222180000_ai_brain. Additive migration: dropping these loses only AI Brain data.
DROP TABLE IF EXISTS "Lead", "CampaignItem", "Campaign", "ResearchItem", "BrainMemory", "KnowledgeItem";
ALTER TABLE "CreativeJob" DROP COLUMN IF EXISTS "campaignId", DROP COLUMN IF EXISTS "itemId";
