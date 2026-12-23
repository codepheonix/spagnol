-- Update 009: keys for an outside assistant (Claude) and the record of every call made with one.
-- Row level security on; the platform's public roles hold nothing.
CREATE TABLE "ApiToken" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "scopes" TEXT[],
    "live" BOOLEAN NOT NULL DEFAULT false,
    "spendLimitUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiToken_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ApiCall" (
    "id" TEXT NOT NULL,
    "tokenId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "requestHash" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "rehearsal" BOOLEAN NOT NULL DEFAULT true,
    "result" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ApiCall_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ApiToken_tokenHash_key" ON "ApiToken"("tokenHash");
CREATE INDEX "ApiToken_ownerId_idx" ON "ApiToken"("ownerId");
CREATE INDEX "ApiToken_brandId_idx" ON "ApiToken"("brandId");
CREATE UNIQUE INDEX "ApiCall_tokenId_idempotencyKey_key" ON "ApiCall"("tokenId", "idempotencyKey");
CREATE INDEX "ApiCall_tokenId_createdAt_idx" ON "ApiCall"("tokenId", "createdAt");
CREATE INDEX "ApiCall_brandId_createdAt_idx" ON "ApiCall"("brandId", "createdAt");
ALTER TABLE "ApiToken" ADD CONSTRAINT "ApiToken_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApiToken" ADD CONSTRAINT "ApiToken_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApiCall" ADD CONSTRAINT "ApiCall_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "ApiToken"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ApiToken" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ApiCall" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "ApiToken" FROM anon; REVOKE ALL ON TABLE "ApiCall" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "ApiToken" FROM authenticated; REVOKE ALL ON TABLE "ApiCall" FROM authenticated; END IF;
END $$;
