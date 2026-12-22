-- AlterTable
ALTER TABLE "CreativeJob" ADD COLUMN     "campaignId" TEXT,
ADD COLUMN     "itemId" TEXT;

-- CreateTable
CREATE TABLE "KnowledgeItem" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "data" JSONB NOT NULL DEFAULT '{}',
    "sourceUrl" TEXT,
    "origin" TEXT NOT NULL DEFAULT 'owner',
    "status" TEXT NOT NULL DEFAULT 'draft',
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrainMemory" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "data" JSONB NOT NULL DEFAULT '{}',
    "refType" TEXT,
    "refId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BrainMemory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResearchItem" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "publishedAt" TIMESTAMP(3),
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "subject" TEXT,
    "engagement" JSONB,
    "structure" TEXT,
    "relevance" TEXT,
    "reliability" TEXT NOT NULL DEFAULT 'publication',
    "adaptation" TEXT,
    "analysis" TEXT NOT NULL DEFAULT 'metadata',

    CONSTRAINT "ResearchItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campaign" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "instruction" TEXT NOT NULL,
    "trigger" TEXT NOT NULL DEFAULT 'manual',
    "weekOf" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'planning',
    "config" JSONB NOT NULL DEFAULT '{}',
    "plan" JSONB,
    "answers" JSONB NOT NULL DEFAULT '{}',
    "diversity" JSONB,
    "aiProvider" TEXT,
    "aiModel" TEXT,
    "error" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Campaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignItem" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "platform" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'it',
    "pillar" TEXT,
    "objective" TEXT,
    "brief" JSONB NOT NULL DEFAULT '{}',
    "content" JSONB,
    "status" TEXT NOT NULL DEFAULT 'planned',
    "qc" JSONB,
    "mediaIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "projectId" TEXT,
    "postId" TEXT,
    "scheduledFor" TIMESTAMP(3),
    "rejectReason" TEXT,
    "aiModel" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "socialAccountId" TEXT,
    "platform" TEXT NOT NULL,
    "threadId" TEXT,
    "messageId" TEXT,
    "intent" TEXT NOT NULL,
    "excerpt" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'enquiry',
    "sourcePostId" TEXT,
    "suggestedReply" TEXT,
    "valueCents" INTEGER,
    "currency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnowledgeItem_brandId_category_status_idx" ON "KnowledgeItem"("brandId", "category", "status");

-- CreateIndex
CREATE INDEX "BrainMemory_brandId_kind_createdAt_idx" ON "BrainMemory"("brandId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "ResearchItem_brandId_discoveredAt_idx" ON "ResearchItem"("brandId", "discoveredAt");

-- CreateIndex
CREATE UNIQUE INDEX "ResearchItem_brandId_url_key" ON "ResearchItem"("brandId", "url");

-- CreateIndex
CREATE INDEX "Campaign_brandId_createdAt_idx" ON "Campaign"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "CampaignItem_brandId_status_idx" ON "CampaignItem"("brandId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignItem_campaignId_index_key" ON "CampaignItem"("campaignId", "index");

-- CreateIndex
CREATE INDEX "Lead_brandId_platform_stage_idx" ON "Lead"("brandId", "platform", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "Lead_brandId_messageId_key" ON "Lead"("brandId", "messageId");

-- AddForeignKey
ALTER TABLE "KnowledgeItem" ADD CONSTRAINT "KnowledgeItem_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrainMemory" ADD CONSTRAINT "BrainMemory_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResearchItem" ADD CONSTRAINT "ResearchItem_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campaign" ADD CONSTRAINT "Campaign_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignItem" ADD CONSTRAINT "CampaignItem_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Closed to the platform's public data API, like every other table (docs/security/README.md).
ALTER TABLE "KnowledgeItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BrainMemory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ResearchItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Campaign" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CampaignItem" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Lead" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE "KnowledgeItem", "BrainMemory", "ResearchItem", "Campaign", "CampaignItem", "Lead" FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE "KnowledgeItem", "BrainMemory", "ResearchItem", "Campaign", "CampaignItem", "Lead" FROM authenticated; END IF;
END $$;
