-- Update 006: the record of what each model answer cost. Row level security on; the platform's public roles hold nothing.
-- Every answer from a model, with its tokens and cost (routing.ts).
CREATE TABLE "AiUsage" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "costUsd" DOUBLE PRECISION,
    "basis" TEXT NOT NULL,
    "ref" TEXT,
    "ms" INTEGER NOT NULL,
    "fallbackFrom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AiUsage_brandId_createdAt_idx" ON "AiUsage"("brandId", "createdAt");
CREATE INDEX "AiUsage_brandId_ref_idx" ON "AiUsage"("brandId", "ref");
ALTER TABLE "AiUsage" ADD CONSTRAINT "AiUsage_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiUsage" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "AiUsage" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "AiUsage" FROM authenticated; END IF;
END $$;
