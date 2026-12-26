-- Update 017: an outside assistant (Claude, ChatGPT) can write a run, and can be connected by signing in.
-- Only adds. Row level security on; the platform's public roles hold nothing.
ALTER TABLE "ApiToken" ADD COLUMN "clientId" TEXT;
ALTER TABLE "ApiToken" ADD COLUMN "refreshHash" TEXT;
ALTER TABLE "ApiToken" ADD COLUMN "prevRefreshHash" TEXT;
ALTER TABLE "ApiToken" ADD COLUMN "refreshedAt" TIMESTAMP(3);
ALTER TABLE "ApiToken" ADD COLUMN "refreshExpiresAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "ApiToken_refreshHash_key" ON "ApiToken"("refreshHash");
CREATE UNIQUE INDEX "ApiToken_prevRefreshHash_key" ON "ApiToken"("prevRefreshHash");
CREATE TABLE "AssistantTask" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "system" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "answeredBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answeredAt" TIMESTAMP(3),
    CONSTRAINT "AssistantTask_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AssistantClient" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "redirectUris" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssistantClient_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "AssistantCode" (
    "id" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "scopes" TEXT[],
    "redirectUri" TEXT NOT NULL,
    "codeChallenge" TEXT NOT NULL,
    "tokenId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AssistantCode_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "AssistantTask_campaignId_step_key" ON "AssistantTask"("campaignId", "step");
CREATE INDEX "AssistantTask_brandId_status_idx" ON "AssistantTask"("brandId", "status");
CREATE UNIQUE INDEX "AssistantCode_codeHash_key" ON "AssistantCode"("codeHash");
ALTER TABLE "AssistantTask" ADD CONSTRAINT "AssistantTask_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantCode" ADD CONSTRAINT "AssistantCode_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "AssistantClient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantCode" ADD CONSTRAINT "AssistantCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistantTask" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistantClient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistantCode" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "AssistantTask", "AssistantClient", "AssistantCode" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "AssistantTask", "AssistantClient", "AssistantCode" FROM authenticated; END IF;
END $$;
