-- Update 006: references carry their kind, creator, public figures (with source and day read) and rights.
-- Existing rows are feed items: they stay "news".
ALTER TABLE "ResearchItem" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'news',
  ADD COLUMN "creator" TEXT, ADD COLUMN "language" TEXT, ADD COLUMN "durationSeconds" INTEGER,
  ADD COLUMN "figures" JSONB, ADD COLUMN "rights" TEXT, ADD COLUMN "rightsUse" TEXT NOT NULL DEFAULT 'reference';
CREATE INDEX "ResearchItem_brandId_kind_idx" ON "ResearchItem"("brandId", "kind");
-- Row level security is already on for this table (20261222180000_ai_brain); no new table is created here.
